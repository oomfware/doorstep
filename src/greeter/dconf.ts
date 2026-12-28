import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {
	DCONF_KEYS,
	LOGIN_SCREEN_SCHEMA,
	SUSPEND_KEYS,
	createVariant,
	isDconfKeyId,
	isSuspendId,
	isValidDconfValue,
	lookupSchemaKey,
	type DconfKey,
	type DconfSettings,
	type DconfType,
} from '../settings/dconf-keys.ts';
import type { Settings } from '../settings/settings.ts';

import { needsExtension } from './extension.ts';
import { readGreeterValue } from './greeter-values.ts';

/** UUID of the shell extension that styles the login screen. */
export const EXTENSION_UUID = 'doorstep@oomfware.dev';

/** Path the background image is installed to. */
export const BACKGROUND_FILE = '/etc/doorstep/background';

/** Path the logo image is installed to. */
export const LOGO_FILE = '/etc/doorstep/logo';

/** Values used for a custom background unless changed. */
export const STOCK_BACKGROUND = { fit: 'zoom', color: '#282828' } as const;

const BACKGROUND = 'org.gnome.desktop.background';
const SHELL = 'org.gnome.shell';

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
				isValidDconfValue(id, value) && !(isDconfKeyId(id) && DCONF_KEYS[id].schema === LOGIN_SCREEN_SCHEMA),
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
			writeString(LOGIN_SCREEN_SCHEMA, 'logo', LOGO_FILE);
			break;
		}
		case 'none': {
			writeString(LOGIN_SCREEN_SCHEMA, 'logo', '');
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
