import GLib from 'gi://GLib';

import { DCONF_RANGES, isValidDconfValue, type DconfSettings } from '../greeter/dconf.ts';
import { getErrorMessage } from '../lib/errors.ts';
import { readTextFileIfExists, writeFile } from '../lib/fs.ts';

const BACKGROUND_TYPES = ['default', 'image', 'color'] as const;
const BACKGROUND_FITS = ['zoom', 'spanned', 'wallpaper'] as const;
const LOGO_TYPES = ['default', 'image', 'none'] as const;

/** Accepted values of the numeric settings that are chosen freely. */
export const SETTING_RANGES = {
	...DCONF_RANGES,
	backgroundBlur: { lower: 0, upper: 100 },
	backgroundDimming: { lower: 0, upper: 100 },
} as const;

/** What is drawn behind the login screen; `default` keeps the stock background. */
export type BackgroundType = (typeof BACKGROUND_TYPES)[number];

/** How a background image is fitted to the monitors. */
export type BackgroundFit = (typeof BACKGROUND_FITS)[number];

/** Which logo is shown on the login screen; `default` keeps the distribution's logo. */
export type LogoType = (typeof LOGO_TYPES)[number];

/** Settings applied through something other than a single dconf key. */
export interface CustomSettings {
	/** what is drawn behind the login screen */
	backgroundType: BackgroundType;
	/** path to the background image; used when `backgroundType` is `image` */
	backgroundImage: string;
	/** how the background image is fitted to the monitors */
	backgroundFit: BackgroundFit;
	/** `#rrggbb` background color; used when `backgroundType` is `color` */
	backgroundColor: string;
	/** blur radius of the background image in pixels */
	backgroundBlur: number;
	/** how much the background image is darkened, in percent */
	backgroundDimming: number;
	/** `#rrggbb` or `#rrggbbaa` color of the top bar text and icons */
	topBarTextColor: string;
	/** `#rrggbb` or `#rrggbbaa` color of the top bar */
	topBarBackgroundColor: string;
	/** enlarge the welcome message */
	enlargeWelcomeMessage: boolean;
	/** which logo is shown */
	logoType: LogoType;
	/** path to the logo image; used when `logoType` is `image` */
	logoImage: string;
	/** user logged in without credentials when GDM starts, or an empty string for nobody */
	automaticLoginUser: string;
}

/** Every setting managed by Doorstep, with a value for each. */
export interface CompleteSettings extends DconfSettings, CustomSettings {}

/** Name of a setting. */
export type SettingId = keyof CompleteSettings;

/** Settings changed by the user; anything left out keeps its stock value. */
export type Settings = Partial<CompleteSettings>;

const isOneOf =
	(choices: readonly string[]) =>
	(value: unknown): boolean =>
		typeof value === 'string' && choices.includes(value);

const isInRange =
	({ lower, upper }: { lower: number; upper: number }) =>
	(value: unknown): boolean =>
		typeof value === 'number' && value >= lower && value <= upper;

const isBoolean = (value: unknown): boolean => typeof value === 'boolean';

const isMatching =
	(pattern: RegExp) =>
	(value: unknown): boolean =>
		typeof value === 'string' && pattern.test(value);

const isAbsolutePath = isMatching(/^\/[^\0\r\n]*$/);

const CUSTOM_VALIDATORS: Record<keyof CustomSettings, (value: unknown) => boolean> = {
	backgroundType: isOneOf(BACKGROUND_TYPES),
	backgroundImage: isAbsolutePath,
	backgroundFit: isOneOf(BACKGROUND_FITS),
	backgroundColor: isMatching(/^#[0-9a-f]{6}$/i),
	backgroundBlur: isInRange(SETTING_RANGES.backgroundBlur),
	backgroundDimming: isInRange(SETTING_RANGES.backgroundDimming),
	topBarTextColor: isMatching(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i),
	topBarBackgroundColor: isMatching(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i),
	enlargeWelcomeMessage: isBoolean,
	logoType: isOneOf(LOGO_TYPES),
	logoImage: isAbsolutePath,
	automaticLoginUser: isMatching(/^([^\s:/\0-\x1f][^:/\0-\x1f]*)?$/),
};

const isCustomSettingId = (id: string): id is keyof CustomSettings => Object.hasOwn(CUSTOM_VALIDATORS, id);

const isValidSetting = (id: string, value: unknown): boolean =>
	isCustomSettingId(id) ? CUSTOM_VALIDATORS[id](value) : isValidDconfValue(id, value);

/**
 * Check whether parsed JSON is an object.
 *
 * @param value parsed JSON
 * @returns whether the value is an object rather than an array, a primitive, or null
 */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Extract valid settings from untrusted data.
 *
 * @param value parsed JSON
 * @returns settings sorted by name, without any unknown names, invalid values, or keys missing from the
 *   installed GNOME version
 */
export const parseSettings = (value: unknown): Settings => {
	if (!isRecord(value)) {
		return {};
	}
	const valid = Object.entries(value).filter(([id, entry]) => isValidSetting(id, entry));
	return Object.fromEntries(valid.toSorted(([left], [right]) => (left < right ? -1 : 1)));
};

/**
 * Default path of the settings file.
 *
 * @returns absolute path of the settings file in the user's config directory
 */
export const defaultSettingsPath = (): string =>
	GLib.build_filenamev([GLib.get_user_config_dir(), 'doorstep', 'settings.json']);

/**
 * Load settings from a JSON file.
 *
 * @param filePath path of the settings file
 * @returns loaded settings, or empty settings if the file does not exist
 * @throws {Error} if the file is not valid JSON
 * @throws {GLib.Error} if the file cannot be read
 */
export const loadSettings = (filePath: string): Settings => {
	const contents = readTextFileIfExists(filePath);
	if (contents === null) {
		return {};
	}
	try {
		return parseSettings(JSON.parse(contents));
	} catch (error) {
		throw new Error(`failed to parse settings file '${filePath}': ${getErrorMessage(error)}`, {
			cause: error,
		});
	}
};

/**
 * Save settings to a JSON file, creating parent directories if needed.
 *
 * @param settings settings to save
 * @param filePath path of the settings file to write
 * @throws {GLib.Error} if the file cannot be written
 */
export const saveSettings = (settings: Settings, filePath: string): void => {
	writeFile(filePath, `${JSON.stringify(settings, null, '\t')}\n`);
};
