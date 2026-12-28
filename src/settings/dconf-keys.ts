import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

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

/** Accepted values of the numeric settings that are chosen freely. */
export const DCONF_RANGES = {
	cursorSize: { lower: 8, upper: 256 },
	textScaling: { lower: 0.5, upper: 3 },
	mouseSpeed: { lower: -1, upper: 1 },
	touchpadSpeed: { lower: -1, upper: 1 },
} as const;

/** GVariant type of a dconf key. */
export type DconfType = 'b' | 'd' | 'i' | 's' | 'u';

/** GSettings key that stores a setting. */
export interface DconfKey {
	/** type of the value */
	type: DconfType;
	/** ID of the schema */
	schema: string;
	/** name of the key */
	key: string;
	/** smallest value accepted in addition to the schema's own range */
	lower?: number;
	/** largest value accepted in addition to the schema's own range */
	upper?: number;
	/** value rejected even though the schema accepts it */
	excluded?: string;
}

/** Settings that GNOME splits into an action and a timeout. */
export type SuspendSettingId = 'acSuspendDelay' | 'batterySuspendDelay';

/** Schema with the settings that only exist on the login screen. */
export const LOGIN_SCREEN_SCHEMA = 'org.gnome.login-screen';

const INTERFACE = 'org.gnome.desktop.interface';
const MOUSE = 'org.gnome.desktop.peripherals.mouse';
const TOUCHPAD = 'org.gnome.desktop.peripherals.touchpad';
const POWER = 'org.gnome.settings-daemon.plugins.power';

/** Keys of the settings that are stored in a single one each. */
export const DCONF_KEYS: Record<Exclude<keyof DconfSettings, SuspendSettingId>, DconfKey> = {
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
	showWelcomeMessage: { type: 'b', schema: LOGIN_SCREEN_SCHEMA, key: 'banner-message-enable' },
	welcomeMessage: { type: 's', schema: LOGIN_SCREEN_SCHEMA, key: 'banner-message-text' },
	disableUserList: { type: 'b', schema: LOGIN_SCREEN_SCHEMA, key: 'disable-user-list' },
	disableRestartButtons: { type: 'b', schema: LOGIN_SCREEN_SCHEMA, key: 'disable-restart-buttons' },
	enableFingerprint: { type: 'b', schema: LOGIN_SCREEN_SCHEMA, key: 'enable-fingerprint-authentication' },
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

/** Keys of the settings that GNOME splits into an action and a timeout. */
export const SUSPEND_KEYS: Record<SuspendSettingId, { action: DconfKey; timeout: DconfKey }> = {
	batterySuspendDelay: {
		action: { type: 's', schema: POWER, key: 'sleep-inactive-battery-type' },
		timeout: { type: 'i', schema: POWER, key: 'sleep-inactive-battery-timeout', lower: 0 },
	},
	acSuspendDelay: {
		action: { type: 's', schema: POWER, key: 'sleep-inactive-ac-type' },
		timeout: { type: 'i', schema: POWER, key: 'sleep-inactive-ac-timeout', lower: 0 },
	},
};

/**
 * Check whether a setting is stored in a single dconf key.
 *
 * @param id name of the setting
 * @returns whether {@link DCONF_KEYS} has an entry for it
 */
export const isDconfKeyId = (id: string): id is keyof typeof DCONF_KEYS => Object.hasOwn(DCONF_KEYS, id);

/**
 * Check whether a setting is stored as an action and a timeout.
 *
 * @param id name of the setting
 * @returns whether {@link SUSPEND_KEYS} has an entry for it
 */
export const isSuspendId = (id: string): id is SuspendSettingId => Object.hasOwn(SUSPEND_KEYS, id);

/**
 * Look up the schema of a dconf key.
 *
 * @param definition key to look up
 * @returns the schema key, or null if the installed GNOME version does not have it
 */
export const lookupSchemaKey = ({ schema, key }: DconfKey): Gio.SettingsSchemaKey | null => {
	const found = Gio.SettingsSchemaSource.get_default()?.lookup(schema, true) ?? null;
	return found?.has_key(key) ? found.get_key(key) : null;
};

/**
 * Convert a value to the type of a dconf key, rounding it for integer types.
 *
 * @param type type of the key
 * @param value value to convert; not trusted
 * @returns the variant, or null if the value does not fit the type
 */
export const createVariant = (type: DconfType, value: unknown): GLib.Variant | null => {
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
 * Read the settings stored in dconf keys, whichever place the keys are read from.
 *
 * @param readKey function that reads the value of a key; the schema guarantees its type
 * @returns value of every dconf-backed setting, as far as `readKey` returned one
 */
export const readDconfSettings = (readKey: (definition: DconfKey) => unknown): DconfSettings => {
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
