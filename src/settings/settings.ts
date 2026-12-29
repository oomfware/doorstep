import GLib from 'gi://GLib';

import * as v from 'valibot';

import { getErrorMessage } from '../lib/errors.ts';
import { readTextFileIfExists, writeFile } from '../lib/fs.ts';
import { numberInRange, validEntries, type EntriesOutput } from '../lib/schemas.ts';

import { DCONF_RANGES, DCONF_SCHEMAS, type DconfSettings } from './dconf-keys.ts';

/** Accepted values of the numeric settings that are chosen freely. */
export const SETTING_RANGES = {
	...DCONF_RANGES,
	backgroundBlur: { lower: 0, upper: 100 },
	backgroundDimming: { lower: 0, upper: 100 },
} as const;

const BackgroundTypeSchema = v.picklist(['default', 'image', 'color']);
const BackgroundFitSchema = v.picklist(['zoom', 'spanned', 'wallpaper']);
const LogoTypeSchema = v.picklist(['default', 'image', 'none']);

/** What is drawn behind the login screen; `default` keeps the stock background. */
export type BackgroundType = v.InferOutput<typeof BackgroundTypeSchema>;

/** How a background image is fitted to the monitors. */
export type BackgroundFit = v.InferOutput<typeof BackgroundFitSchema>;

/** Which logo is shown on the login screen; `default` keeps the distribution's logo. */
export type LogoType = v.InferOutput<typeof LogoTypeSchema>;

// these end up in stylesheets and configuration files, so the patterns must not let through any syntax
const AbsolutePathSchema = v.pipe(v.string(), v.regex(/^\/[^\0\r\n]*$/));
const OpaqueColorSchema = v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/i));
const ColorSchema = v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i));
const UserNameSchema = v.pipe(v.string(), v.regex(/^([^\s:/\0-\x1f][^:/\0-\x1f]*)?$/));

const CUSTOM_SCHEMAS = {
	/** what is drawn behind the login screen */
	backgroundType: BackgroundTypeSchema,
	/** path to the background image; used when `backgroundType` is `image` */
	backgroundImage: AbsolutePathSchema,
	/** how the background image is fitted to the monitors */
	backgroundFit: BackgroundFitSchema,
	/** `#rrggbb` background color; used when `backgroundType` is `color` */
	backgroundColor: OpaqueColorSchema,
	/** blur radius of the background image in pixels */
	backgroundBlur: numberInRange(SETTING_RANGES.backgroundBlur),
	/** how much the background image is darkened, in percent */
	backgroundDimming: numberInRange(SETTING_RANGES.backgroundDimming),
	/** `#rrggbb` or `#rrggbbaa` color of the top bar text and icons */
	topBarTextColor: ColorSchema,
	/** `#rrggbb` or `#rrggbbaa` color of the top bar */
	topBarBackgroundColor: ColorSchema,
	/** enlarge the welcome message */
	enlargeWelcomeMessage: v.boolean(),
	/** which logo is shown */
	logoType: LogoTypeSchema,
	/** path to the logo image; used when `logoType` is `image` */
	logoImage: AbsolutePathSchema,
	/** user logged in without credentials when GDM starts, or an empty string for nobody */
	automaticLoginUser: UserNameSchema,
};

/** Settings applied through something other than a single dconf key. */
export type CustomSettings = EntriesOutput<typeof CUSTOM_SCHEMAS>;

/** Every setting managed by Doorstep, with a value for each. */
export interface CompleteSettings extends DconfSettings, CustomSettings {}

/** Name of a setting. */
export type SettingId = keyof CompleteSettings;

/** Settings changed by the user; anything left out keeps its stock value. */
export type Settings = Partial<CompleteSettings>;

// settings and the files rendered from them are compared as text, which relies on the order being stable
/**
 * Schema that extracts valid settings from an object.
 *
 * The result is sorted by name, without any unknown names, invalid values, or keys missing from the installed
 * GNOME version.
 */
export const SettingsSchema = validEntries({ ...DCONF_SCHEMAS, ...CUSTOM_SCHEMAS });

/** Like {@link SettingsSchema}, but treats anything other than an object as empty settings. */
export const LenientSettingsSchema = v.fallback(SettingsSchema, {});

/**
 * Extract valid settings from untrusted data.
 *
 * @param value parsed JSON
 * @returns settings accepted by {@link SettingsSchema}, or empty settings if the value is not an object
 */
export const parseSettings = (value: unknown): Settings => v.parse(LenientSettingsSchema, value);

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
 * @throws {Error} if a parent directory cannot be created
 * @throws {GLib.Error} if the file cannot be written
 */
export const saveSettings = (settings: Settings, filePath: string): void => {
	writeFile(filePath, `${JSON.stringify(settings, null, '\t')}\n`);
};
