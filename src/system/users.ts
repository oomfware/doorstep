import GLib from 'gi://GLib';

import { mapDefined, unique } from '@mary-ext/array-fns';

import { readTextFile } from '../lib/fs.ts';

const FIRST_REGULAR_USER_ID = 1000;
const LAST_REGULAR_USER_ID = 60000;

/**
 * List the people who can log in on this computer.
 *
 * @returns sorted user names, always including the current user
 * @throws {GLib.Error} if the user database cannot be read
 */
export const listUsers = (): string[] => {
	const currentUser = GLib.get_user_name();
	const currentUsers = currentUser !== null && currentUser !== 'root' ? [currentUser] : [];

	const passwdUsers = mapDefined(readTextFile('/etc/passwd').split('\n'), (line) => {
		const [name, , id, , , , shell = ''] = line.split(':');
		const userId = Number(id);
		if (userId < FIRST_REGULAR_USER_ID || userId > LAST_REGULAR_USER_ID || /(nologin|false)$/.test(shell)) {
			return undefined;
		}
		return name;
	});

	// oxlint-disable-next-line unicorn/no-array-sort -- local array
	return unique([...currentUsers, ...passwdUsers]).sort((a, b) => a.localeCompare(b));
};
