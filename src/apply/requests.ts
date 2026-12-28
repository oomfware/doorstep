import GLib from 'gi://GLib';

import {
	findCustomConf,
	readCustomConf,
	restoreAutomaticLogin,
	setAutomaticLoginUser,
} from '../greeter/custom-conf.ts';
import {
	DCONF_SETTINGS_FILE,
	cleanUpDconfProfile,
	compileDatabase,
	installDconfProfile,
} from '../greeter/dconf-profile.ts';
import { EXTENSION_UUID } from '../greeter/dconf.ts';
import { needsExtension } from '../greeter/extension.ts';
import { pathExists, pathInRoot, readFile, removeFile, writeFile } from '../lib/fs.ts';
import { isRecord, parseSettings, type Settings } from '../settings/settings.ts';

import {
	APPLIED_STATE_FILE,
	IMAGES,
	IMAGE_IDS,
	computeChecksum,
	findOriginalAutomaticLogin,
	ownsAutomaticLogin,
	readAppliedState,
	renderFiles,
	toAppliedSettings,
	usesImage,
	type AppliedState,
	type ImageId,
} from './applied-state.ts';

/** Path where GNOME 49+ reads the system-wide monitor configuration, including for the login screen. */
export const MONITORS_FILE = '/etc/xdg/monitors.xml';

/** Image contents to install. */
export interface ImageData {
	/** SHA-256 checksum of the original image */
	sourceChecksum: string;
	/** contents to install */
	data: Uint8Array;
}

/** Change to the system configuration, performed as root. */
export type Request =
	| { type: 'apply'; settings: Settings; images: Partial<Record<ImageId, ImageData>> }
	| { type: 'install-monitors'; contents: string }
	| { type: 'reset' };

/** Options for {@link performRequest}. */
export interface PerformRequestOptions {
	/** root directory to change, or `/` for the live system */
	root: string;
	/** change to make */
	request: Request;
}

interface AutomaticLoginChange {
	/** new contents of the configuration file, or null to leave it alone */
	contents: string | null;
	original: AppliedState['originalAutomaticLogin'];
}

/**
 * Serialize a request for the privileged helper.
 *
 * @param request request to serialize
 * @returns JSON with binary data encoded as base64
 */
export const serializeRequest = (request: Request): string =>
	JSON.stringify(request, (_key, value: unknown) =>
		value instanceof Uint8Array ? GLib.base64_encode(value) : value,
	);

/**
 * Parse a request received by the privileged helper.
 *
 * @param contents JSON produced by {@link serializeRequest}; not trusted
 * @returns request containing only valid settings
 * @throws {Error} if the request is malformed
 */
export const parseRequest = (contents: string): Request => {
	const parsed: unknown = JSON.parse(contents);
	if (!isRecord(parsed)) {
		throw new Error('malformed request');
	}
	switch (parsed.type) {
		case 'apply': {
			const images: Partial<Record<ImageId, ImageData>> = {};
			for (const image of IMAGE_IDS) {
				const entry = isRecord(parsed.images) ? parsed.images[image] : undefined;
				if (isRecord(entry) && typeof entry.data === 'string' && typeof entry.sourceChecksum === 'string') {
					images[image] = { sourceChecksum: entry.sourceChecksum, data: GLib.base64_decode(entry.data) };
				}
			}
			return { type: 'apply', settings: parseSettings(parsed.settings), images };
		}
		case 'install-monitors': {
			if (typeof parsed.contents !== 'string') {
				throw new Error('malformed request');
			}
			return { type: 'install-monitors', contents: parsed.contents };
		}
		case 'reset': {
			return { type: 'reset' };
		}
		default: {
			throw new Error('unknown request');
		}
	}
};

const isExtensionInstalled = (): boolean =>
	GLib.get_system_data_dirs().some((directory) =>
		pathExists(
			GLib.build_filenamev([directory, 'gnome-shell', 'extensions', EXTENSION_UUID, 'metadata.json']),
		),
	);

const writeState = (root: string, state: AppliedState): void => {
	const path = pathInRoot(root, APPLIED_STATE_FILE);
	if (Object.keys(state.settings).length > 0 || state.monitorsChecksum !== null) {
		writeFile(path, `${JSON.stringify(state, null, '\t')}\n`);
		return;
	}
	removeFile(path);
	const directory = GLib.path_get_dirname(path);
	if (pathExists(directory)) {
		// fails if someone else put files there, which is fine
		GLib.rmdir(directory);
	}
};

const planAutomaticLogin = (
	root: string,
	user: string | undefined,
	previous: AppliedState,
): AutomaticLoginChange => {
	if (user === undefined && previous.settings.automaticLoginUser === undefined) {
		return { contents: null, original: null };
	}
	const contents = readCustomConf(root);
	const original = findOriginalAutomaticLogin(contents, previous);
	if (user !== undefined) {
		return { contents: setAutomaticLoginUser(contents, user), original };
	}
	const isOurs = ownsAutomaticLogin(contents, previous);
	return { contents: isOurs ? restoreAutomaticLogin(contents, original) : null, original: null };
};

const applySettings = (
	root: string,
	requested: Settings,
	images: Partial<Record<ImageId, ImageData>>,
): void => {
	const previous = readAppliedState(root);
	const settings = toAppliedSettings(root, requested);
	const sourceChecksums: AppliedState['sourceChecksums'] = {};

	// check everything that can be checked before making the first change
	if (root === '/' && needsExtension(settings) && !isExtensionInstalled()) {
		throw new Error(`the '${EXTENSION_UUID}' shell extension is not installed`);
	}
	for (const image of IMAGE_IDS) {
		const path = pathInRoot(root, IMAGES[image].installedFile);
		if (usesImage(settings, image) && images[image] === undefined && !pathExists(path)) {
			throw new Error(`the ${image} image is missing`);
		}
	}
	const automaticLogin = planAutomaticLogin(root, settings.automaticLoginUser, previous);

	for (const image of IMAGE_IDS) {
		const path = pathInRoot(root, IMAGES[image].installedFile);
		const contents = images[image];
		if (!usesImage(settings, image)) {
			removeFile(path);
		} else if (contents === undefined) {
			sourceChecksums[image] = previous.sourceChecksums[image];
		} else {
			writeFile(path, contents.data);
			sourceChecksums[image] = contents.sourceChecksum;
		}
	}
	const files = renderFiles(settings);
	for (const [file, contents] of Object.entries(files)) {
		if (contents === null) {
			removeFile(pathInRoot(root, file));
		} else {
			writeFile(pathInRoot(root, file), contents);
		}
	}
	if (files[DCONF_SETTINGS_FILE] !== null) {
		installDconfProfile(root);
	} else {
		cleanUpDconfProfile(root);
	}
	// a reset relies on this record, so keep it even if compiling fails
	writeState(root, {
		settings,
		sourceChecksums,
		monitorsChecksum: previous.monitorsChecksum,
		originalAutomaticLogin: automaticLogin.original,
	});
	if (automaticLogin.contents !== null) {
		writeFile(findCustomConf(root), automaticLogin.contents);
	}
	compileDatabase(root);
};

const installMonitors = (root: string, contents: string): void => {
	const data = new TextEncoder().encode(contents);
	writeFile(pathInRoot(root, MONITORS_FILE), data);
	writeState(root, { ...readAppliedState(root), monitorsChecksum: computeChecksum(data) });
};

const removeMonitors = (root: string): void => {
	const state = readAppliedState(root);
	const path = pathInRoot(root, MONITORS_FILE);
	// leave the file alone if something else has replaced it
	if (state.monitorsChecksum !== null && pathExists(path)) {
		if (computeChecksum(readFile(path)) === state.monitorsChecksum) {
			removeFile(path);
		}
	}
	writeState(root, { ...state, monitorsChecksum: null });
};

/**
 * Change the system configuration. Requires write access to `root`.
 *
 * With any root other than `/`, only files below it are touched.
 *
 * @param options root directory and change to make
 * @throws {Error} if a required image or the shell extension is missing, or the dconf database cannot be
 *   compiled
 * @throws {GLib.Error} if a file cannot be read or written, or `custom.conf` is malformed
 */
export const performRequest = ({ root, request }: PerformRequestOptions): void => {
	switch (request.type) {
		case 'apply': {
			applySettings(root, request.settings, request.images);
			break;
		}
		case 'install-monitors': {
			installMonitors(root, request.contents);
			break;
		}
		case 'reset': {
			// compiling the dconf database comes last, since it fails if someone else's file is malformed
			removeMonitors(root);
			applySettings(root, {}, {});
			break;
		}
	}
};
