import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {
	getAutomaticLoginUser,
	readAutomaticLogin,
	readAutomaticLoginUser,
	readCustomConf,
	type AutomaticLogin,
} from '../greeter/custom-conf.ts';
import {
	DCONF_SETTINGS_FILE,
	isDatabaseCompiled,
	isDconfProfileInstalled,
} from '../greeter/dconf-profile.ts';
import { BACKGROUND_FILE, LOGO_FILE, readStockDconfSettings, renderDconf } from '../greeter/dconf.ts';
import {
	GREETER_CONFIG_FILE,
	GREETER_STYLESHEET_FILE,
	renderGreeterConfig,
	renderGreeterStylesheet,
} from '../greeter/extension.ts';
import { pathExists, pathInRoot, readFile, readTextFile, readTextFileIfExists } from '../lib/fs.ts';
import { isRecord, parseSettings, type Settings } from '../settings/settings.ts';

/** Path of the record of what was last applied. */
export const APPLIED_STATE_FILE = '/etc/doorstep/applied.json';

/** Installed path and related settings for each image. */
export const IMAGES = {
	background: { typeId: 'backgroundType', settingId: 'backgroundImage', installedFile: BACKGROUND_FILE },
	logo: { typeId: 'logoType', settingId: 'logoImage', installedFile: LOGO_FILE },
} as const;

/** Images installed for the login screen. */
export type ImageId = keyof typeof IMAGES;

/** Every image that can be installed. */
export const IMAGE_IDS: readonly ImageId[] = ['background', 'logo'];

/** Record of what was last applied. */
export interface AppliedState {
	/** applied settings, with image paths pointing at the installed copies */
	settings: Settings;
	/** SHA-256 checksums of the original images, which may have been shrunk before being installed */
	sourceChecksums: Partial<Record<ImageId, string>>;
	/** SHA-256 checksum of the installed monitor configuration, or null if none was installed */
	monitorsChecksum: string | null;
	/** automatic login keys from before Doorstep changed them, or null if it did not */
	originalAutomaticLogin: AutomaticLogin | null;
}

/**
 * Check whether an image is used by the settings.
 *
 * @param settings settings to inspect
 * @param image image to look for
 * @returns whether the image has to be installed
 */
export const usesImage = (settings: Settings, image: ImageId): boolean =>
	settings[IMAGES[image].typeId] === 'image';

/**
 * Reduce settings to those that affect the login screen, with image paths pointing at the installed copies.
 *
 * @param root root directory the settings are meant for, or `/` for the live system
 * @param settings settings to reduce
 * @returns settings that are equal for equal results
 */
export const toAppliedSettings = (root: string, settings: Settings): Settings => {
	const unused = new Set<string>();
	if (!usesImage(settings, 'background')) {
		unused.add('backgroundImage').add('backgroundFit').add('backgroundBlur').add('backgroundDimming');
	}
	if (settings.backgroundType !== 'color') {
		unused.add('backgroundColor');
	}
	if (!usesImage(settings, 'logo')) {
		unused.add('logoImage');
	}
	const hasMessage = settings.welcomeMessage !== undefined || settings.enlargeWelcomeMessage !== undefined;
	// reading stock values can start other processes, so avoid it when it makes no difference
	if (hasMessage && !(settings.showWelcomeMessage ?? readStockDconfSettings(root).showWelcomeMessage)) {
		unused.add('welcomeMessage').add('enlargeWelcomeMessage');
	}
	const used = Object.entries(settings).filter(([id]) => !unused.has(id));
	const result: Settings = Object.fromEntries(used);
	for (const image of IMAGE_IDS) {
		if (usesImage(settings, image)) {
			result[IMAGES[image].settingId] = IMAGES[image].installedFile;
		}
	}
	return parseSettings(result);
};

/**
 * Render the text files that make up the given settings.
 *
 * @param settings settings to render
 * @returns contents by path; null for files that must not exist
 */
export const renderFiles = (settings: Settings): Record<string, string | null> => ({
	[GREETER_CONFIG_FILE]: renderGreeterConfig(settings),
	[GREETER_STYLESHEET_FILE]: renderGreeterStylesheet(settings),
	[DCONF_SETTINGS_FILE]: renderDconf(settings),
});

/**
 * Compute the checksum used to recognize files.
 *
 * @param data file contents
 * @returns hexadecimal SHA-256 checksum
 * @throws {Error} if the checksum cannot be computed
 */
export const computeChecksum = (data: Uint8Array): string => {
	const checksum = GLib.compute_checksum_for_data(GLib.ChecksumType.SHA256, data);
	if (checksum === null) {
		throw new Error('failed to compute checksum');
	}
	return checksum;
};

/**
 * Read the record of what was last applied.
 *
 * @param root root directory, or `/` for the live system
 * @returns the record, or an empty one if it is missing or unreadable
 */
export const readAppliedState = (root: string): AppliedState => {
	const state: AppliedState = {
		settings: {},
		sourceChecksums: {},
		monitorsChecksum: null,
		originalAutomaticLogin: null,
	};
	let parsed: unknown;
	try {
		parsed = JSON.parse(readTextFile(pathInRoot(root, APPLIED_STATE_FILE)));
	} catch {
		return state;
	}
	if (!isRecord(parsed)) {
		return state;
	}
	state.settings = parseSettings(parsed.settings);
	if (typeof parsed.monitorsChecksum === 'string') {
		state.monitorsChecksum = parsed.monitorsChecksum;
	}
	if (isRecord(parsed.originalAutomaticLogin)) {
		const { enable, user } = parsed.originalAutomaticLogin;
		state.originalAutomaticLogin = {
			enable: typeof enable === 'string' ? enable : null,
			user: typeof user === 'string' ? user : null,
		};
	}
	for (const image of IMAGE_IDS) {
		const checksum = isRecord(parsed.sourceChecksums) ? parsed.sourceChecksums[image] : undefined;
		if (typeof checksum === 'string') {
			state.sourceChecksums[image] = checksum;
		}
	}
	return state;
};

const checksumCache = new Map<string, { version: string; checksum: string }>();

// the settings window compares images after every change, so avoid hashing unchanged files again
const computeFileChecksum = (path: string): string => {
	const info = Gio.File.new_for_path(path).query_info(
		'standard::size,time::modified,time::modified-usec',
		Gio.FileQueryInfoFlags.NONE,
		null,
	);
	const modified = info.get_modification_date_time()?.to_unix_usec() ?? 0;
	const version = `${info.get_size()}-${modified}`;
	const cached = checksumCache.get(path);
	if (cached?.version === version) {
		return cached.checksum;
	}
	const checksum = computeChecksum(readFile(path));
	checksumCache.set(path, { version, checksum });
	return checksum;
};

const isImageApplied = (root: string, image: ImageId, sourceFile: string, state: AppliedState): boolean => {
	const installedFile = pathInRoot(root, IMAGES[image].installedFile);
	if (!pathExists(installedFile)) {
		return false;
	}
	if (sourceFile === IMAGES[image].installedFile) {
		return true;
	}
	return pathExists(sourceFile) && computeFileChecksum(sourceFile) === state.sourceChecksums[image];
};

/**
 * Check whether the current automatic login was set by Doorstep.
 *
 * @param contents contents of GDM's configuration file
 * @param state record of what was last applied
 * @returns whether the user is the applied one, rather than one set by someone else since
 * @throws {GLib.Error} if the contents are malformed
 */
export const ownsAutomaticLogin = (contents: string, state: AppliedState): boolean =>
	readAutomaticLoginUser(contents) === state.settings.automaticLoginUser;

/**
 * Find the automatic login keys that a reset has to end up with.
 *
 * @param contents contents of GDM's configuration file
 * @param state record of what was last applied
 * @returns keys from before Doorstep changed them, or the current ones if they were set by someone else
 * @throws {GLib.Error} if the contents are malformed
 */
export const findOriginalAutomaticLogin = (contents: string, state: AppliedState): AutomaticLogin => {
	if (!ownsAutomaticLogin(contents, state)) {
		return readAutomaticLogin(contents);
	}
	return state.originalAutomaticLogin ?? { enable: null, user: null };
};

/**
 * Read the user that GDM logs in automatically when Doorstep does not change it.
 *
 * @param root root directory, or `/` for the live system
 * @returns name of the user, or an empty string when automatic login is off or cannot be read
 */
export const readStockAutomaticLoginUser = (root: string): string => {
	try {
		return getAutomaticLoginUser(findOriginalAutomaticLogin(readCustomConf(root), readAppliedState(root)));
	} catch {
		return '';
	}
};

/**
 * Check whether applying the given settings would change nothing.
 *
 * @param root root directory, or `/` for the live system
 * @param settings settings to compare against the installed files
 * @returns whether the settings are already in effect
 */
export const isApplied = (root: string, settings: Settings): boolean => {
	const state = readAppliedState(root);
	const wanted = toAppliedSettings(root, settings);
	if (JSON.stringify(wanted) !== JSON.stringify(state.settings)) {
		return false;
	}
	try {
		const files = renderFiles(wanted);
		return (
			Object.entries(files).every(
				([file, contents]) => readTextFileIfExists(pathInRoot(root, file)) === contents,
			) &&
			(files[DCONF_SETTINGS_FILE] === null || isDconfProfileInstalled(root)) &&
			isDatabaseCompiled(root) &&
			(wanted.automaticLoginUser === undefined ||
				readAutomaticLoginUser(readCustomConf(root)) === wanted.automaticLoginUser) &&
			IMAGE_IDS.every(
				(image) =>
					!usesImage(wanted, image) ||
					isImageApplied(root, image, settings[IMAGES[image].settingId] ?? '', state),
			)
		);
	} catch {
		return false;
	}
};
