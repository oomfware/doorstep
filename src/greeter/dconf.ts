import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type { Settings } from '../settings/settings.ts';

import { needsExtension } from './extension.ts';
import { readGreeterValue } from './greeter-values.ts';

/** Color schemes supported by the login screen; `default` is dark. */
export type ColorScheme = 'default' | 'prefer-light';

/** Clock formats supported by GNOME. */
export type ClockFormat = '12h' | '24h';

/** Pointer acceleration profiles supported by GNOME. */
export type AccelProfile = 'default' | 'flat' | 'adaptive';

/** Touchpad event modes supported by GNOME. */
export type SendEvents = 'enabled' | 'disabled' | 'disabled-on-external-mouse';

/** Power button actions supported by GNOME. */
export type PowerButtonAction = 'nothing' | 'suspend' | 'hibernate' | 'interactive';

/** Settings stored as GSettings keys in the GDM greeter's dconf database. */
export interface DconfSettings {
	/** light or dark menus; the rest of the login screen is always dark */
	colorScheme: ColorScheme;
	/** GNOME accent color; distributions may add their own */
	accentColor: string;
	/** icon theme name */
	iconTheme: string;
	/** cursor theme name */
	cursorTheme: string;
	/** cursor size in pixels */
	cursorSize: number;
	/** Pango font description, e.g. `Sans 11` */
	font: string;
	/** text scaling factor */
	textScaling: number;
	/** clock format */
	clockFormat: ClockFormat;
	/** show the date in the top bar clock */
	clockShowDate: boolean;
	/** show the weekday in the top bar clock */
	clockShowWeekday: boolean;
	/** show seconds in the top bar clock */
	clockShowSeconds: boolean;
	/** show the battery percentage in the top bar */
	showBatteryPercentage: boolean;
	/** show the welcome message */
	showWelcomeMessage: boolean;
	/** text of the welcome message */
	welcomeMessage: string;
	/** hide the user list */
	disableUserList: boolean;
	/** hide the restart buttons */
	disableRestartButtons: boolean;
	/** allow fingerprint authentication */
	enableFingerprint: boolean;
	/** mouse acceleration profile */
	mouseAcceleration: AccelProfile;
	/** natural scrolling for mice */
	mouseNaturalScroll: boolean;
	/** mouse pointer speed in the [-1, 1] range */
	mouseSpeed: number;
	/** when the touchpad emits events */
	touchpadSendEvents: SendEvents;
	/** tap to click */
	touchpadTapToClick: boolean;
	/** natural scrolling for touchpads */
	touchpadNaturalScroll: boolean;
	/** touchpad pointer speed in the [-1, 1] range */
	touchpadSpeed: number;
	/** action taken when the power button is pressed */
	powerButtonAction: PowerButtonAction;
	/** seconds of inactivity before the screen turns off, or 0 for never */
	screenBlankDelay: number;
	/** seconds of inactivity before suspending on battery power, or 0 for never */
	batterySuspendDelay: number;
	/** seconds of inactivity before suspending on AC power, or 0 for never */
	acSuspendDelay: number;
}

/** UUID of the shell extension that styles the login screen. */
export const EXTENSION_UUID = 'doorstep@oomfware.dev';

/** Path the background image is installed to. */
export const BACKGROUND_FILE = '/etc/doorstep/background';

/** Path the logo image is installed to. */
export const LOGO_FILE = '/etc/doorstep/logo';

/** Values used for a custom background unless changed. */
export const STOCK_BACKGROUND = { fit: 'zoom', color: '#282828' } as const;

/** Accepted values of the numeric settings that are chosen freely. */
export const DCONF_RANGES = {
	cursorSize: { lower: 8, upper: 256 },
	textScaling: { lower: 0.5, upper: 3 },
	mouseSpeed: { lower: -1, upper: 1 },
	touchpadSpeed: { lower: -1, upper: 1 },
} as const;

type DconfType = 'b' | 'd' | 'i' | 's' | 'u';

interface DconfKey {
	type: DconfType;
	schema: string;
	key: string;
	/** smallest value accepted in addition to the schema's own range */
	lower?: number;
	/** largest value accepted in addition to the schema's own range */
	upper?: number;
	/** value rejected even though the schema accepts it */
	excluded?: string;
}

type SuspendSettingId = 'acSuspendDelay' | 'batterySuspendDelay';

const INTERFACE = 'org.gnome.desktop.interface';
const LOGIN_SCREEN = 'org.gnome.login-screen';
const MOUSE = 'org.gnome.desktop.peripherals.mouse';
const TOUCHPAD = 'org.gnome.desktop.peripherals.touchpad';
const POWER = 'org.gnome.settings-daemon.plugins.power';
const BACKGROUND = 'org.gnome.desktop.background';
const SHELL = 'org.gnome.shell';

const DCONF_KEYS: Record<Exclude<keyof DconfSettings, SuspendSettingId>, DconfKey> = {
	// the login screen is dark by default
	colorScheme: { type: 's', schema: INTERFACE, key: 'color-scheme', excluded: 'prefer-dark' },
	accentColor: { type: 's', schema: INTERFACE, key: 'accent-color' },
	iconTheme: { type: 's', schema: INTERFACE, key: 'icon-theme' },
	cursorTheme: { type: 's', schema: INTERFACE, key: 'cursor-theme' },
	cursorSize: { type: 'i', schema: INTERFACE, key: 'cursor-size', ...DCONF_RANGES.cursorSize },
	font: { type: 's', schema: INTERFACE, key: 'font-name' },
	textScaling: { type: 'd', schema: INTERFACE, key: 'text-scaling-factor', ...DCONF_RANGES.textScaling },
	clockFormat: { type: 's', schema: INTERFACE, key: 'clock-format' },
	clockShowDate: { type: 'b', schema: INTERFACE, key: 'clock-show-date' },
	clockShowWeekday: { type: 'b', schema: INTERFACE, key: 'clock-show-weekday' },
	clockShowSeconds: { type: 'b', schema: INTERFACE, key: 'clock-show-seconds' },
	showBatteryPercentage: { type: 'b', schema: INTERFACE, key: 'show-battery-percentage' },
	showWelcomeMessage: { type: 'b', schema: LOGIN_SCREEN, key: 'banner-message-enable' },
	welcomeMessage: { type: 's', schema: LOGIN_SCREEN, key: 'banner-message-text' },
	disableUserList: { type: 'b', schema: LOGIN_SCREEN, key: 'disable-user-list' },
	disableRestartButtons: { type: 'b', schema: LOGIN_SCREEN, key: 'disable-restart-buttons' },
	enableFingerprint: { type: 'b', schema: LOGIN_SCREEN, key: 'enable-fingerprint-authentication' },
	mouseAcceleration: { type: 's', schema: MOUSE, key: 'accel-profile' },
	mouseNaturalScroll: { type: 'b', schema: MOUSE, key: 'natural-scroll' },
	mouseSpeed: { type: 'd', schema: MOUSE, key: 'speed', ...DCONF_RANGES.mouseSpeed },
	touchpadSendEvents: { type: 's', schema: TOUCHPAD, key: 'send-events' },
	touchpadTapToClick: { type: 'b', schema: TOUCHPAD, key: 'tap-to-click' },
	touchpadNaturalScroll: { type: 'b', schema: TOUCHPAD, key: 'natural-scroll' },
	touchpadSpeed: { type: 'd', schema: TOUCHPAD, key: 'speed', ...DCONF_RANGES.touchpadSpeed },
	powerButtonAction: { type: 's', schema: POWER, key: 'power-button-action' },
	screenBlankDelay: { type: 'u', schema: 'org.gnome.desktop.session', key: 'idle-delay' },
};

// GNOME splits these into an action and a timeout
const SUSPEND_KEYS: Record<SuspendSettingId, { action: DconfKey; timeout: DconfKey }> = {
	batterySuspendDelay: {
		action: { type: 's', schema: POWER, key: 'sleep-inactive-battery-type' },
		timeout: { type: 'i', schema: POWER, key: 'sleep-inactive-battery-timeout', lower: 0 },
	},
	acSuspendDelay: {
		action: { type: 's', schema: POWER, key: 'sleep-inactive-ac-type' },
		timeout: { type: 'i', schema: POWER, key: 'sleep-inactive-ac-timeout', lower: 0 },
	},
};

const isDconfKeyId = (id: string): id is keyof typeof DCONF_KEYS => Object.hasOwn(DCONF_KEYS, id);

const isSuspendId = (id: string): id is SuspendSettingId => Object.hasOwn(SUSPEND_KEYS, id);

const lookupSchemaKey = ({ schema, key }: DconfKey): Gio.SettingsSchemaKey | null => {
	const found = Gio.SettingsSchemaSource.get_default()?.lookup(schema, true) ?? null;
	return found?.has_key(key) ? found.get_key(key) : null;
};

const createVariant = (type: DconfType, value: unknown): GLib.Variant | null => {
	switch (type) {
		case 'b': {
			return typeof value === 'boolean' ? GLib.Variant.new_boolean(value) : null;
		}
		case 's': {
			return typeof value === 'string' && !value.includes('\0') ? GLib.Variant.new_string(value) : null;
		}
		case 'd': {
			return typeof value === 'number' && Number.isFinite(value) ? GLib.Variant.new_double(value) : null;
		}
		case 'i': {
			return typeof value === 'number' && Math.abs(value) <= 0x7fffffff
				? GLib.Variant.new_int32(Math.round(value))
				: null;
		}
		case 'u': {
			return typeof value === 'number' && value >= 0 && value <= 0xffffffff
				? GLib.Variant.new_uint32(Math.round(value))
				: null;
		}
	}
};

const isValidKeyValue = (definition: DconfKey, value: unknown): boolean => {
	const { type, lower = -Infinity, upper = Infinity, excluded } = definition;
	const variant = createVariant(type, value);
	if (variant === null || (typeof value === 'number' && (value < lower || value > upper))) {
		return false;
	}
	if (excluded !== undefined && value === excluded) {
		return false;
	}
	return lookupSchemaKey(definition)?.range_check(variant) ?? false;
};

/**
 * Check whether a value can be stored for a dconf-backed setting.
 *
 * @param id name of the setting
 * @param value value to check
 * @returns whether the setting exists in the installed GNOME version and accepts the value
 */
export const isValidDconfValue = (id: string, value: unknown): boolean => {
	if (isSuspendId(id)) {
		return isValidKeyValue(SUSPEND_KEYS[id].timeout, value);
	}
	return isDconfKeyId(id) && isValidKeyValue(DCONF_KEYS[id], value);
};

const FALLBACK_VALUES: Record<DconfType, unknown> = { b: false, d: 0, i: 0, s: '', u: 0 };

const readDconfSettings = (readKey: (definition: DconfKey) => unknown): DconfSettings => {
	const values: Record<string, unknown> = {};
	for (const [id, definition] of Object.entries(DCONF_KEYS)) {
		values[id] = readKey(definition);
	}
	for (const [id, { action, timeout }] of Object.entries(SUSPEND_KEYS)) {
		values[id] = readKey(action) === 'nothing' ? 0 : readKey(timeout);
	}
	if (values.colorScheme === DCONF_KEYS.colorScheme.excluded) {
		values.colorScheme = 'default';
	}
	// both tables together cover every key, and the schemas guarantee the value types
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return values as unknown as DconfSettings;
};

/**
 * List the accent colors supported by the installed GNOME version.
 *
 * @returns names of the colors, including those added by the distribution
 */
export const listAccentColors = (): string[] => {
	const range = lookupSchemaKey(DCONF_KEYS.accentColor)?.get_range().recursiveUnpack<[string, string[]]>();
	return range?.[1] ?? [];
};

/**
 * Read the value every dconf-backed setting has when Doorstep changes nothing.
 *
 * @param root root directory with the dconf configuration, or `/` for the live system
 * @returns stock values, including changes made by the distribution or the administrator
 */
export const readStockDconfSettings = (root: string): DconfSettings =>
	readDconfSettings((definition) => {
		const { type, schema, key } = definition;
		const value = readGreeterValue(root, schema, key) ?? lookupSchemaKey(definition)?.get_default_value();
		return value?.deepUnpack() ?? FALLBACK_VALUES[type];
	});

/**
 * Read the current user's desktop settings.
 *
 * @returns values from the current session, except for those that only exist on the login screen
 */
export const readSessionSettings = (): Settings => {
	const settings = readDconfSettings((definition) =>
		lookupSchemaKey(definition) === null
			? undefined
			: new Gio.Settings({ schemaId: definition.schema }).get_value(definition.key).deepUnpack(),
	);
	return Object.fromEntries(
		Object.entries(settings).filter(
			([id, value]) =>
				isValidDconfValue(id, value) && !(isDconfKeyId(id) && DCONF_KEYS[id].schema === LOGIN_SCREEN),
		),
	);
};

/**
 * Render the GDM greeter's dconf settings file.
 *
 * @param settings settings to write
 * @returns dconf keyfile contents, or null if there is nothing to write
 */
export const renderDconf = (settings: Settings): string | null => {
	const keyFile = new GLib.KeyFile();
	let isEmpty = true;
	const write = (schema: string, key: string, value: GLib.Variant | null): void => {
		if (value !== null) {
			keyFile.set_value(schema.replaceAll('.', '/'), key, value.print(true));
			isEmpty = false;
		}
	};
	const writeString = (schema: string, key: string, value: string): void =>
		write(schema, key, GLib.Variant.new_string(value));

	for (const [id, value] of Object.entries(settings)) {
		if (isDconfKeyId(id)) {
			const { type, schema, key } = DCONF_KEYS[id];
			write(schema, key, createVariant(type, value));
		} else if (isSuspendId(id)) {
			const { action, timeout } = SUSPEND_KEYS[id];
			writeString(action.schema, action.key, value === 0 ? 'nothing' : 'suspend');
			if (value !== 0) {
				write(timeout.schema, timeout.key, createVariant(timeout.type, value));
			}
		}
	}

	switch (settings.logoType) {
		case 'image': {
			writeString(LOGIN_SCREEN, 'logo', LOGO_FILE);
			break;
		}
		case 'none': {
			writeString(LOGIN_SCREEN, 'logo', '');
			break;
		}
	}

	switch (settings.backgroundType) {
		case 'image': {
			const uri = `file://${BACKGROUND_FILE}`;
			writeString(BACKGROUND, 'picture-uri', uri);
			writeString(BACKGROUND, 'picture-uri-dark', uri);
			writeString(BACKGROUND, 'picture-options', settings.backgroundFit ?? STOCK_BACKGROUND.fit);
			break;
		}
		case 'color': {
			writeString(BACKGROUND, 'picture-options', 'none');
			writeString(BACKGROUND, 'color-shading-type', 'solid');
			writeString(BACKGROUND, 'primary-color', settings.backgroundColor ?? STOCK_BACKGROUND.color);
			break;
		}
	}

	if (needsExtension(settings)) {
		write(SHELL, 'enabled-extensions', GLib.Variant.new_strv([EXTENSION_UUID]));
		// the extension must keep loading after an upgrade to a GNOME version it does not list yet
		write(SHELL, 'disable-extension-version-validation', GLib.Variant.new_boolean(true));
	}

	return isEmpty ? null : `# generated by Doorstep\n${keyFile.to_data()[0]}`;
};
