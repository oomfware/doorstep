import GLib from 'gi://GLib';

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
	const users = new Set<string>();
	const currentUser = GLib.get_user_name();
	if (currentUser !== null && currentUser !== 'root') {
		users.add(currentUser);
	}
	for (const line of readTextFile('/etc/passwd').split('\n')) {
		const [name, , id, , , , shell = ''] = line.split(':');
		const userId = Number(id);
		if (
			userId >= FIRST_REGULAR_USER_ID &&
			userId <= LAST_REGULAR_USER_ID &&
			!/(nologin|false)$/.test(shell)
		) {
			users.add(name);
		}
	}
	return [...users].toSorted((a, b) => a.localeCompare(b));
};
