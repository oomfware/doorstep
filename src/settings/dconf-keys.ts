import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as v from 'valibot';

import { numberInRange, type EntriesOutput } from '../lib/schemas.ts';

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
export const DCONF_KEYS = {
	colorScheme: { type: 's', schema: INTERFACE, key: 'color-scheme' },
	accentColor: { type: 's', schema: INTERFACE, key: 'accent-color' },
	iconTheme: { type: 's', schema: INTERFACE, key: 'icon-theme' },
	cursorTheme: { type: 's', schema: INTERFACE, key: 'cursor-theme' },
	cursorSize: { type: 'i', schema: INTERFACE, key: 'cursor-size' },
	font: { type: 's', schema: INTERFACE, key: 'font-name' },
	textScaling: { type: 'd', schema: INTERFACE, key: 'text-scaling-factor' },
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
	mouseSpeed: { type: 'd', schema: MOUSE, key: 'speed' },
	touchpadSendEvents: { type: 's', schema: TOUCHPAD, key: 'send-events' },
	touchpadTapToClick: { type: 'b', schema: TOUCHPAD, key: 'tap-to-click' },
	touchpadNaturalScroll: { type: 'b', schema: TOUCHPAD, key: 'natural-scroll' },
	touchpadSpeed: { type: 'd', schema: TOUCHPAD, key: 'speed' },
	powerButtonAction: { type: 's', schema: POWER, key: 'power-button-action' },
	screenBlankDelay: { type: 'u', schema: 'org.gnome.desktop.session', key: 'idle-delay' },
} satisfies Record<string, DconfKey>;

/** Keys of the settings that GNOME splits into an action and a timeout. */
export const SUSPEND_KEYS: Record<SuspendSettingId, { action: DconfKey; timeout: DconfKey }> = {
	batterySuspendDelay: {
		action: { type: 's', schema: POWER, key: 'sleep-inactive-battery-type' },
		timeout: { type: 'i', schema: POWER, key: 'sleep-inactive-battery-timeout' },
	},
	acSuspendDelay: {
		action: { type: 's', schema: POWER, key: 'sleep-inactive-ac-type' },
		timeout: { type: 'i', schema: POWER, key: 'sleep-inactive-ac-timeout' },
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
 * @param value value to convert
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

// #region schemas

const ColorSchemeSchema = v.picklist(['default', 'prefer-light']);
const ClockFormatSchema = v.picklist(['12h', '24h']);
const AccelProfileSchema = v.picklist(['default', 'flat', 'adaptive']);
const SendEventsSchema = v.picklist(['enabled', 'disabled', 'disabled-on-external-mouse']);
const PowerButtonActionSchema = v.picklist(['nothing', 'suspend', 'hibernate', 'interactive']);
const DelaySchema = v.pipe(v.number(), v.minValue(0));

/** Color schemes supported by the login screen; `default` is dark. */
export type ColorScheme = v.InferOutput<typeof ColorSchemeSchema>;

/** Clock formats supported by GNOME. */
export type ClockFormat = v.InferOutput<typeof ClockFormatSchema>;

/** Pointer acceleration profiles supported by GNOME. */
export type AccelProfile = v.InferOutput<typeof AccelProfileSchema>;

/** Touchpad event modes supported by GNOME. */
export type SendEvents = v.InferOutput<typeof SendEventsSchema>;

/** Power button actions supported by GNOME. */
export type PowerButtonAction = v.InferOutput<typeof PowerButtonActionSchema>;

// the installed GNOME version may lack the key or accept fewer values
const storedIn = <TSchema extends v.GenericSchema<unknown, boolean | number | string>>(
	definition: DconfKey,
	schema: TSchema,
) => {
	return v.pipe(
		schema,
		v.check((value) => {
			const variant = createVariant(definition.type, value);
			return variant !== null && (lookupSchemaKey(definition)?.range_check(variant) ?? false);
		}),
	);
};

/** Schemas of the settings stored as GSettings keys in the GDM greeter's dconf database. */
export const DCONF_SCHEMAS = {
	/** light or dark menus; the rest of the login screen is always dark */
	colorScheme: storedIn(DCONF_KEYS.colorScheme, ColorSchemeSchema),
	/** GNOME accent color; distributions may add their own */
	accentColor: storedIn(DCONF_KEYS.accentColor, v.string()),
	/** icon theme name */
	iconTheme: storedIn(DCONF_KEYS.iconTheme, v.string()),
	/** cursor theme name */
	cursorTheme: storedIn(DCONF_KEYS.cursorTheme, v.string()),
	/** cursor size in pixels */
	cursorSize: storedIn(DCONF_KEYS.cursorSize, numberInRange(DCONF_RANGES.cursorSize)),
	/** Pango font description, e.g. `Sans 11` */
	font: storedIn(DCONF_KEYS.font, v.string()),
	/** text scaling factor */
	textScaling: storedIn(DCONF_KEYS.textScaling, numberInRange(DCONF_RANGES.textScaling)),
	/** clock format */
	clockFormat: storedIn(DCONF_KEYS.clockFormat, ClockFormatSchema),
	/** show the date in the top bar clock */
	clockShowDate: storedIn(DCONF_KEYS.clockShowDate, v.boolean()),
	/** show the weekday in the top bar clock */
	clockShowWeekday: storedIn(DCONF_KEYS.clockShowWeekday, v.boolean()),
	/** show seconds in the top bar clock */
	clockShowSeconds: storedIn(DCONF_KEYS.clockShowSeconds, v.boolean()),
	/** show the battery percentage in the top bar */
	showBatteryPercentage: storedIn(DCONF_KEYS.showBatteryPercentage, v.boolean()),
	/** show the welcome message */
	showWelcomeMessage: storedIn(DCONF_KEYS.showWelcomeMessage, v.boolean()),
	/** text of the welcome message */
	welcomeMessage: storedIn(DCONF_KEYS.welcomeMessage, v.string()),
	/** hide the user list */
	disableUserList: storedIn(DCONF_KEYS.disableUserList, v.boolean()),
	/** hide the restart buttons */
	disableRestartButtons: storedIn(DCONF_KEYS.disableRestartButtons, v.boolean()),
	/** allow fingerprint authentication */
	enableFingerprint: storedIn(DCONF_KEYS.enableFingerprint, v.boolean()),
	/** mouse acceleration profile */
	mouseAcceleration: storedIn(DCONF_KEYS.mouseAcceleration, AccelProfileSchema),
	/** natural scrolling for mice */
	mouseNaturalScroll: storedIn(DCONF_KEYS.mouseNaturalScroll, v.boolean()),
	/** mouse pointer speed in the [-1, 1] range */
	mouseSpeed: storedIn(DCONF_KEYS.mouseSpeed, numberInRange(DCONF_RANGES.mouseSpeed)),
	/** when the touchpad emits events */
	touchpadSendEvents: storedIn(DCONF_KEYS.touchpadSendEvents, SendEventsSchema),
	/** tap to click */
	touchpadTapToClick: storedIn(DCONF_KEYS.touchpadTapToClick, v.boolean()),
	/** natural scrolling for touchpads */
	touchpadNaturalScroll: storedIn(DCONF_KEYS.touchpadNaturalScroll, v.boolean()),
	/** touchpad pointer speed in the [-1, 1] range */
	touchpadSpeed: storedIn(DCONF_KEYS.touchpadSpeed, numberInRange(DCONF_RANGES.touchpadSpeed)),
	/** action taken when the power button is pressed */
	powerButtonAction: storedIn(DCONF_KEYS.powerButtonAction, PowerButtonActionSchema),
	/** seconds of inactivity before the screen turns off, or 0 for never */
	screenBlankDelay: storedIn(DCONF_KEYS.screenBlankDelay, DelaySchema),
	/** seconds of inactivity before suspending on battery power, or 0 for never */
	batterySuspendDelay: storedIn(SUSPEND_KEYS.batterySuspendDelay.timeout, DelaySchema),
	/** seconds of inactivity before suspending on AC power, or 0 for never */
	acSuspendDelay: storedIn(SUSPEND_KEYS.acSuspendDelay.timeout, DelaySchema),
} satisfies Record<keyof typeof DCONF_KEYS | SuspendSettingId, v.GenericSchema>;

/** Settings stored as GSettings keys in the GDM greeter's dconf database. */
export type DconfSettings = EntriesOutput<typeof DCONF_SCHEMAS>;

// #endregion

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
 * @param readKey function that reads the value of a key; the GSettings schema guarantees its type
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
	// the login screen is dark by default
	if (values.colorScheme === 'prefer-dark') {
		values.colorScheme = 'default';
	}
	// DCONF_KEYS and SUSPEND_KEYS together cover every setting, and the GSettings schemas guarantee the types
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return values as unknown as DconfSettings;
};
