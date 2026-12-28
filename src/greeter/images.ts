import type { Settings } from '../settings/settings.ts';

/** Path the background image is installed to. */
export const BACKGROUND_FILE = '/etc/doorstep/background';

/** Path the logo image is installed to. */
export const LOGO_FILE = '/etc/doorstep/logo';

/** Installed path and related settings for each image. */
export const IMAGES = {
	background: { typeId: 'backgroundType', settingId: 'backgroundImage', installedFile: BACKGROUND_FILE },
	logo: { typeId: 'logoType', settingId: 'logoImage', installedFile: LOGO_FILE },
} as const;

/** Images installed for the login screen. */
export type ImageId = keyof typeof IMAGES;

/** Every image that can be installed. */
export const IMAGE_IDS: readonly ImageId[] = ['background', 'logo'];

/**
 * Check whether an image is used by the settings.
 *
 * @param settings settings to inspect
 * @param image image to look for
 * @returns whether the image has to be installed
 */
export const usesImage = (settings: Settings, image: ImageId): boolean =>
	settings[IMAGES[image].typeId] === 'image';
