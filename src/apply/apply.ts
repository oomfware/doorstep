import GLib from 'gi://GLib';

import { IMAGES, IMAGE_IDS, usesImage } from '../greeter/images.ts';
import { isMonitorConfiguration } from '../greeter/monitors.ts';
import { readTextFileIfExists } from '../lib/fs.ts';
import type { Settings } from '../settings/settings.ts';

import { requestChange } from './privileged.ts';
import { readImage } from './read-image.ts';
import type { RequestImages } from './requests.ts';

/** Options for {@link applySettings}. */
export interface ApplySettingsOptions {
	/** root directory to install into, or `/` for the live system */
	root: string;
	/** settings to apply */
	settings: Settings;
}

/** Options for {@link applyMonitors}. */
export interface ApplyMonitorsOptions {
	/** root directory to install into, or `/` for the live system */
	root: string;
	/** path of the monitor configuration to install */
	sourceFile: string;
}

/**
 * Apply settings to the login screen, replacing all previously applied settings.
 *
 * Images are read with the current user's permissions before asking for authentication.
 *
 * @param options root directory and settings
 * @returns a promise that resolves once the settings have been applied
 * @throws {Error} if an image is missing, or the change cannot be made
 */
export const applySettings = async ({ root, settings }: ApplySettingsOptions): Promise<void> => {
	const images: RequestImages = {};
	for (const image of IMAGE_IDS) {
		const { settingId, installedFile } = IMAGES[image];
		const path = settings[settingId];
		if (!usesImage(settings, image)) {
			continue;
		}
		if (path === undefined) {
			throw new Error(`no ${image} image is chosen`);
		}
		// the installed copy is already in place after reverting to the applied settings
		if (path !== installedFile) {
			images[image] = readImage(path);
		}
	}
	await requestChange({ root, request: { type: 'apply', settings, images } });
};

/**
 * Bring what was applied up to date after an update to GDM. Does nothing if no settings are applied.
 *
 * @param root root directory, or `/` for the live system
 * @returns a promise that resolves once everything is up to date
 * @throws {Error} if GDM no longer has a dconf profile of its own, or the change cannot be made
 */
export const refreshSettings = (root: string): Promise<void> =>
	requestChange({ root, request: { type: 'refresh' } });

/**
 * Undo everything applied by Doorstep.
 *
 * @param root root directory to reset, or `/` for the live system
 * @returns a promise that resolves once the stock configuration is back
 * @throws {Error} if the change cannot be made
 */
export const resetSettings = (root: string): Promise<void> =>
	requestChange({ root, request: { type: 'reset' } });

/**
 * Default path of the current user's monitor configuration.
 *
 * @returns absolute path of the user's monitors.xml file
 */
export const defaultMonitorsPath = (): string =>
	GLib.build_filenamev([GLib.get_user_config_dir(), 'monitors.xml']);

/**
 * Use a monitor configuration for the login screen.
 *
 * @param options root directory and source file
 * @returns a promise that resolves once the file has been installed
 * @throws {Error} if the source file is not a monitor configuration, or the change cannot be made
 */
export const applyMonitors = async ({ root, sourceFile }: ApplyMonitorsOptions): Promise<void> => {
	const contents = readTextFileIfExists(sourceFile);
	if (contents === null) {
		throw new Error(`no monitor configuration found; change a display option in Settings to create it`);
	}
	if (!isMonitorConfiguration(contents)) {
		throw new Error(`'${sourceFile}' is not a monitor configuration`);
	}
	await requestChange({ root, request: { type: 'install-monitors', contents } });
};
