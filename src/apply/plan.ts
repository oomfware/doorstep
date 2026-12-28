import { readCustomConf } from '../greeter/custom-conf.ts';
import {
	DCONF_SETTINGS_FILE,
	isDatabaseCompiled,
	isDconfProfileInstalled,
} from '../greeter/dconf-profile.ts';
import { readStockDconfSettings, renderDconf } from '../greeter/dconf.ts';
import {
	GREETER_CONFIG_FILE,
	GREETER_STYLESHEET_FILE,
	renderGreeterConfig,
	renderGreeterStylesheet,
} from '../greeter/extension.ts';
import { IMAGES, IMAGE_IDS, usesImage, type ImageId } from '../greeter/images.ts';
import { computeFileChecksum } from '../lib/checksum.ts';
import { pathExists, pathInRoot, readTextFileIfExists } from '../lib/fs.ts';
import { parseSettings, type Settings } from '../settings/settings.ts';

import { readAppliedState, type AppliedState } from './applied-state.ts';
import { ownsAutomaticLogin } from './automatic-login.ts';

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
			(files[DCONF_SETTINGS_FILE] === null || isDconfProfileInstalled(root, state.profileChecksum)) &&
			isDatabaseCompiled(root) &&
			(wanted.automaticLoginUser === undefined || ownsAutomaticLogin(readCustomConf(root), state)) &&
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
