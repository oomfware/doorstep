import GLib from 'gi://GLib';

import { pathExists, pathInRoot, readTextFileIfExists } from '../lib/fs.ts';

// Debian and its derivatives rename GDM to gdm3, and Debian itself renames the file too
const GDM3_DIRECTORY = '/etc/gdm3';
const DEBIAN_CONF_FILE = `${GDM3_DIRECTORY}/daemon.conf`;
const UBUNTU_CONF_FILE = `${GDM3_DIRECTORY}/custom.conf`;
const UPSTREAM_CONF_FILE = '/etc/gdm/custom.conf';

/** Automatic login keys as written in `custom.conf`; null for those that are missing. */
export interface AutomaticLogin {
	/** whether automatic login is on */
	enable: string | null;
	/** name of the user to log in */
	user: string | null;
}

const GROUP = 'daemon';
const ENABLE_KEY = 'AutomaticLoginEnable';
const USER_KEY = 'AutomaticLogin';

const parseCustomConf = (contents: string): GLib.KeyFile => {
	const keyFile = new GLib.KeyFile();
	if (contents.trim() !== '') {
		const { length } = new TextEncoder().encode(contents);
		keyFile.load_from_data(contents, length, GLib.KeyFileFlags.KEEP_COMMENTS);
	}
	return keyFile;
};

const hasKey = (keyFile: GLib.KeyFile, key: string): boolean =>
	keyFile.has_group(GROUP) && keyFile.get_keys(GROUP)[0].includes(key);

/**
 * Find the configuration file read by the distribution's GDM daemon.
 *
 * @param root root directory, or `/` for the live system
 * @returns absolute path of the file, including the root; the file may not exist
 */
export const findCustomConf = (root: string): string => {
	if (!pathExists(pathInRoot(root, GDM3_DIRECTORY))) {
		return pathInRoot(root, UPSTREAM_CONF_FILE);
	}
	const debianFile = pathInRoot(root, DEBIAN_CONF_FILE);
	return pathExists(debianFile) ? debianFile : pathInRoot(root, UBUNTU_CONF_FILE);
};

/**
 * Read the configuration file of the distribution's GDM daemon.
 *
 * @param root root directory, or `/` for the live system
 * @returns file contents, or an empty string if the file does not exist
 * @throws {GLib.Error} if the file exists but cannot be read
 */
export const readCustomConf = (root: string): string => readTextFileIfExists(findCustomConf(root)) ?? '';

/**
 * Read the automatic login keys from GDM's `custom.conf`.
 *
 * @param contents file contents
 * @returns the keys exactly as they are written in the file
 * @throws {GLib.Error} if the contents are malformed
 */
export const readAutomaticLogin = (contents: string): AutomaticLogin => {
	const keyFile = parseCustomConf(contents);
	const read = (key: string): string | null => (hasKey(keyFile, key) ? keyFile.get_value(GROUP, key) : null);
	return { enable: read(ENABLE_KEY), user: read(USER_KEY) };
};

/**
 * Put back automatic login keys in GDM's `custom.conf`, preserving everything else.
 *
 * @param contents existing file contents
 * @param automaticLogin keys returned by {@link readAutomaticLogin}
 * @returns updated file contents
 * @throws {GLib.Error} if the existing contents are malformed
 */
export const restoreAutomaticLogin = (contents: string, automaticLogin: AutomaticLogin): string => {
	const keyFile = parseCustomConf(contents);
	const write = (key: string, value: string | null): void => {
		if (value !== null) {
			keyFile.set_value(GROUP, key, value);
		} else if (hasKey(keyFile, key)) {
			keyFile.remove_key(GROUP, key);
		}
	};
	write(ENABLE_KEY, automaticLogin.enable);
	write(USER_KEY, automaticLogin.user);
	return keyFile.to_data()[0];
};

/**
 * Change who is logged in automatically in GDM's `custom.conf`, preserving everything else.
 *
 * @param contents existing file contents, or an empty string
 * @param user name of the user to log in, or an empty string to turn automatic login off
 * @returns updated file contents
 * @throws {GLib.Error} if the existing contents are malformed
 */
export const setAutomaticLoginUser = (contents: string, user: string): string => {
	const keyFile = parseCustomConf(contents);
	keyFile.set_boolean(GROUP, ENABLE_KEY, user !== '');
	if (user !== '') {
		// GDM does not unescape values, so they must not be escaped either
		keyFile.set_value(GROUP, USER_KEY, user);
	}
	return keyFile.to_data()[0];
};

/**
 * Get the user that GDM logs in automatically for the given keys.
 *
 * @param automaticLogin keys returned by {@link readAutomaticLogin}
 * @returns name of the user, or an empty string when automatic login is off
 */
export const getAutomaticLoginUser = ({ enable, user }: AutomaticLogin): string => {
	// GDM ignores case and accepts numbers, unlike GLib
	const isEnabled = enable !== null && ['true', '1'].includes(enable.toLowerCase());
	return isEnabled ? (user ?? '') : '';
};

/**
 * Read the user that GDM logs in automatically.
 *
 * @param contents file contents
 * @returns name of the user, or an empty string when automatic login is off
 * @throws {GLib.Error} if the contents are malformed
 */
export const readAutomaticLoginUser = (contents: string): string =>
	getAutomaticLoginUser(readAutomaticLogin(contents));
