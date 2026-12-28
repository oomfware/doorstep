import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { mapDefined } from '@mary-ext/array-fns';

import { getErrorMessage } from '../lib/errors.ts';

const BUS_NAME = 'org.freedesktop.locale1';
const OBJECT_PATH = '/org/freedesktop/locale1';

// a limit of XKB itself
const MAX_LAYOUTS = 4;

const CALL_TIMEOUT_MS = 120_000;

/** Keyboard configuration in the format used by systemd-localed. */
export interface SystemKeyboard {
	/** comma-separated layout names */
	layouts: string;
	/** comma-separated variant names, one for each layout */
	variants: string;
	/** comma-separated XKB options */
	options: string;
}

/**
 * Convert GNOME's input sources to a system keyboard configuration.
 *
 * @param sources pairs of source type and ID; only `xkb` sources can be used on the login screen
 * @param options XKB options
 * @returns keyboard configuration, or null if there is no usable layout
 */
export const toSystemKeyboard = (
	sources: readonly (readonly [string, string])[],
	options: readonly string[],
): SystemKeyboard | null => {
	const layouts = mapDefined(sources, ([type, id]) => (type === 'xkb' ? id.split('+') : undefined)).slice(
		0,
		MAX_LAYOUTS,
	);
	if (layouts.length === 0) {
		return null;
	}
	return {
		layouts: layouts.map(([layout]) => layout).join(','),
		variants: layouts.map(([, variant = '']) => variant).join(','),
		options: options.join(','),
	};
};

const readSessionKeyboard = (): SystemKeyboard | null => {
	const settings = new Gio.Settings({ schemaId: 'org.gnome.desktop.input-sources' });
	const sources = settings.get_value('sources').deepUnpack<[string, string][]>();
	return toSystemKeyboard(sources, settings.get_strv('xkb-options'));
};

const call = (
	connection: Gio.DBusConnection,
	interfaceName: string,
	method: string,
	parameters: GLib.Variant,
): Promise<GLib.Variant> =>
	new Promise((resolve, reject) => {
		connection.call(
			BUS_NAME,
			OBJECT_PATH,
			interfaceName,
			method,
			parameters,
			null,
			Gio.DBusCallFlags.ALLOW_INTERACTIVE_AUTHORIZATION,
			CALL_TIMEOUT_MS,
			null,
			(_connection, result) => {
				try {
					resolve(connection.call_finish(result));
				} catch (error) {
					reject(error instanceof Error ? error : new Error(getErrorMessage(error)));
				}
			},
		);
	});

/**
 * Use the current user's keyboard layouts for the whole system, including the login screen.
 *
 * The login screen ignores its own GSettings and only offers the system's layouts. The keyboard model and the
 * text console's layout are kept.
 *
 * @returns a promise that resolves once the layouts have been changed
 * @throws {Error} if there is no usable layout, authentication fails, or the layouts cannot be changed
 * @throws {GLib.Error} if the system bus is not available
 */
export const applyKeyboardLayouts = async (): Promise<void> => {
	const keyboard = readSessionKeyboard();
	if (keyboard === null) {
		throw new Error('none of your keyboard layouts can be used on the login screen');
	}
	const connection = Gio.bus_get_sync(Gio.BusType.SYSTEM, null);
	const reply = await call(
		connection,
		'org.freedesktop.DBus.Properties',
		'Get',
		new GLib.Variant('(ss)', [BUS_NAME, 'X11Model']),
	);
	const [model] = reply.recursiveUnpack<[string]>();
	await call(
		connection,
		BUS_NAME,
		'SetX11Keyboard',
		new GLib.Variant('(ssssbb)', [keyboard.layouts, model, keyboard.variants, keyboard.options, false, true]),
	);
};
