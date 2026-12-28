import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { difference } from '@mary-ext/array-fns';

import {
	getModificationTime,
	listDirectory,
	pathExists,
	pathInRoot,
	readFile,
	readTextFileIfExists,
	removeFile,
	writeFile,
} from '../lib/fs.ts';

/** Path of the administrator's override for the GDM greeter's dconf profile. */
export const DCONF_PROFILE_FILE = '/etc/dconf/profile/gdm';

const UPSTREAM_PROFILE_FILE = '/usr/share/dconf/profile/gdm';
const SYSTEM_DATABASES = '/etc/dconf/db';
const DATABASE_FILE = `${SYSTEM_DATABASES}/gdm`;
const DATABASE_DIRECTORY = `${DATABASE_FILE}.d`;
const DATABASE_LINE = 'system-db:gdm';
const SETTINGS_FILE_NAME = '99-doorstep';

/** Path of the dconf settings file written for the GDM greeter. */
export const DCONF_SETTINGS_FILE = `${DATABASE_DIRECTORY}/${SETTINGS_FILE_NAME}`;

const FALLBACK_PROFILE = 'user-db:user\nfile-db:/usr/share/gdm/greeter-dconf-defaults\n';

const hasDatabase = (profile: string): boolean =>
	profile.split('\n').some((line) => line.trim() === DATABASE_LINE);

// earlier databases win, so ours goes right below the greeter's own
const addDatabase = (profile: string): string => {
	const lines = profile.split('\n');
	const userIndex = lines.findIndex((line) => line.trim().startsWith('user-db:'));
	return lines.toSpliced(userIndex + 1, 0, DATABASE_LINE).join('\n');
};

const readUpstreamProfile = (root: string): string =>
	readTextFileIfExists(pathInRoot(root, UPSTREAM_PROFILE_FILE)) ?? FALLBACK_PROFILE;

const readProfile = (root: string): string =>
	readTextFileIfExists(pathInRoot(root, DCONF_PROFILE_FILE)) ?? readUpstreamProfile(root);

const listSettingsFiles = (root: string): string[] =>
	difference(listDirectory(pathInRoot(root, DATABASE_DIRECTORY)), ['locks']);

// Fedora's GDM package owns an empty directory for locks
const hasDatabaseFiles = (root: string): boolean =>
	listSettingsFiles(root).length > 0 ||
	listDirectory(pathInRoot(root, `${DATABASE_DIRECTORY}/locks`)).length > 0;

/**
 * Check whether the GDM greeter reads the `gdm` system database.
 *
 * @param root root directory, or `/` for the live system
 * @returns whether the profile in use includes the database
 * @throws {GLib.Error} if the profile cannot be read
 */
export const isDconfProfileInstalled = (root: string): boolean => hasDatabase(readProfile(root));

/**
 * Make the GDM greeter read the `gdm` system database, keeping any existing override.
 *
 * Does nothing if it already does, as in Fedora's own profile.
 *
 * @param root root directory, or `/` for the live system
 * @throws {GLib.Error} if the profile cannot be read or written
 */
export const installDconfProfile = (root: string): void => {
	const profile = readProfile(root);
	if (!hasDatabase(profile)) {
		writeFile(pathInRoot(root, DCONF_PROFILE_FILE), addDatabase(profile));
	}
};

const compile = (database: string, directory: string): void => {
	const subprocess = Gio.Subprocess.new(
		['dconf', 'compile', database, directory],
		Gio.SubprocessFlags.STDERR_PIPE,
	);
	const [, , stderr] = subprocess.communicate_utf8(null, null);
	if (!subprocess.get_successful()) {
		throw new Error(`failed to compile the dconf database: ${stderr.trim()}`);
	}
};

/**
 * Compile the `gdm` system database, if there is one.
 *
 * Unlike `dconf update`, this is not affected by problems in other databases.
 *
 * @param root root directory, or `/` for the live system
 * @throws {Error} if a file in the database directory is malformed
 * @throws {GLib.Error} if `dconf` cannot be run
 */
export const compileDatabase = (root: string): void => {
	const directory = pathInRoot(root, DATABASE_DIRECTORY);
	if (!pathExists(directory)) {
		return;
	}
	const database = pathInRoot(root, DATABASE_FILE);
	compile(database, directory);
	// the greeter runs as another user, so the umask must not apply
	GLib.chmod(database, 0o644);
};

/**
 * Check whether the `gdm` system database includes the latest changes to its directory.
 *
 * @param root root directory, or `/` for the live system
 * @returns whether compiling the database again would change nothing
 * @throws {GLib.Error} if the database directory cannot be read
 */
export const isDatabaseCompiled = (root: string): boolean => {
	const directory = pathInRoot(root, DATABASE_DIRECTORY);
	const changed = getModificationTime(directory);
	const compiled = getModificationTime(pathInRoot(root, DATABASE_FILE));
	if (changed === null) {
		return true;
	}
	return compiled === null ? !hasDatabaseFiles(root) : compiled >= changed;
};

/**
 * Remove the profile override and system database if nothing else uses them.
 *
 * Both are left alone while other files exist in the database directory, such as those written by GDM's own
 * `gdm-config` tool. An override with other changes is never removed.
 *
 * @param root root directory, or `/` for the live system
 * @throws {GLib.Error} if a file cannot be read or removed
 */
export const cleanUpDconfProfile = (root: string): void => {
	const profile = pathInRoot(root, DCONF_PROFILE_FILE);
	const installedProfile = addDatabase(readUpstreamProfile(root));
	if (hasDatabaseFiles(root) || readTextFileIfExists(profile) !== installedProfile) {
		return;
	}
	removeFile(profile);
	removeFile(pathInRoot(root, DATABASE_FILE));
	// fails if the directory is missing or still has one for locks, which is fine
	GLib.rmdir(pathInRoot(root, DATABASE_DIRECTORY));
};

// the compiled database includes our settings, so build another one from the remaining files
const compileStockDatabase = (root: string, workDirectory: string): string => {
	const source = pathInRoot(root, DATABASE_DIRECTORY);
	const database = `${workDirectory}/gdm`;
	const names = difference(listSettingsFiles(root), [SETTINGS_FILE_NAME]);
	for (const name of names) {
		writeFile(`${database}.d/${name}`, readFile(`${source}/${name}`));
	}
	if (names.length > 0) {
		compile(database, `${database}.d`);
	}
	return database;
};

/**
 * Write a dconf profile with everything the GDM greeter reads, except for Doorstep's own settings.
 *
 * @param root root directory, or `/` for the live system
 * @param workDirectory existing directory to write the profile and its databases to
 * @returns absolute path of the profile
 * @throws {Error} if another file in the database directory is malformed
 * @throws {GLib.Error} if a file cannot be read or written
 */
export const writeStockProfile = (root: string, workDirectory: string): string => {
	const profile = readProfile(root);
	// applying also puts any other files for this database into effect, so count them from the start
	const lines = (hasDatabase(profile) ? profile : addDatabase(profile)).split('\n').flatMap((line) => {
		const [, type, name] = /^\s*(system-db|file-db):(\S+)/.exec(line) ?? [];
		switch (type) {
			case 'system-db': {
				const isShared = line.trim() !== DATABASE_LINE;
				const database = isShared
					? pathInRoot(root, `${SYSTEM_DATABASES}/${name}`)
					: compileStockDatabase(root, workDirectory);
				return [`file-db:${database}`];
			}
			case 'file-db': {
				return [`file-db:${pathInRoot(root, name)}`];
			}
			default: {
				// `user-db` would be the current user's instead of the greeter's
				return [];
			}
		}
	});
	const path = `${workDirectory}/profile`;
	writeFile(path, `${lines.join('\n')}\n`);
	return path;
};
