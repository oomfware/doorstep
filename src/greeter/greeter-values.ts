import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { createTempDir, removeRecursively } from '../lib/fs.ts';

import { writeStockProfile } from './dconf-profile.ts';

// distributions use this name for defaults that only apply to the login screen
const GREETER_DESKTOP = 'GNOME-Greeter:GNOME';

// printed values by schema and key, separated by a space, for each root directory
const cache = new Map<string, ReadonlyMap<string, string>>();

// GSettings picks its profile and desktop once per process, so this takes another one
const listValues = (profile: string): string => {
	const launcher = Gio.SubprocessLauncher.new(
		Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE,
	);
	launcher.setenv('DCONF_PROFILE', profile, true);
	launcher.setenv('GSETTINGS_BACKEND', 'dconf', true);
	launcher.setenv('XDG_CURRENT_DESKTOP', GREETER_DESKTOP, true);
	const [, stdout] = launcher.spawnv(['gsettings', 'list-recursively']).communicate_utf8(null, null);
	return stdout;
};

const readValues = (root: string): ReadonlyMap<string, string> => {
	const workDirectory = createTempDir();
	try {
		const values = new Map<string, string>();
		for (const line of listValues(writeStockProfile(root, workDirectory)).split('\n')) {
			const [, name, value] = /^(\S+ \S+) (.*)$/.exec(line) ?? [];
			if (name !== undefined) {
				values.set(name, value);
			}
		}
		return values;
	} finally {
		removeRecursively(workDirectory);
	}
};

const readCachedValues = (root: string): ReadonlyMap<string, string> => {
	let values = cache.get(root);
	if (values === undefined) {
		try {
			values = readValues(root);
		} catch (error) {
			logError(error);
			values = new Map();
		}
		cache.set(root, values);
	}
	return values;
};

/**
 * Read the value a GSettings key has on the login screen when Doorstep changes nothing.
 *
 * All values are read once for each root directory and remembered from then on.
 *
 * @param root root directory with the dconf configuration, or `/` for the live system; schemas always come
 *   from the live system
 * @param schema ID of the schema
 * @param key name of the key
 * @returns the value, or null if the key does not exist or cannot be read
 */
export const readGreeterValue = (root: string, schema: string, key: string): GLib.Variant | null => {
	const value = readCachedValues(root).get(`${schema} ${key}`);
	return value === undefined ? null : GLib.Variant.parse(null, value, null, null);
};
