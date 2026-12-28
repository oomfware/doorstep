import {
	getAutomaticLoginUser,
	readAutomaticLogin,
	readAutomaticLoginUser,
	readCustomConf,
	restoreAutomaticLogin,
	setAutomaticLoginUser,
	type AutomaticLogin,
} from '../greeter/custom-conf.ts';

import { readAppliedState, type AppliedState } from './applied-state.ts';

/** Change to the automatic login keys in GDM's configuration file. */
export interface AutomaticLoginChange {
	/** new contents of the configuration file, or null to leave it alone */
	contents: string | null;
	/** keys to go back to on a reset, or null if Doorstep no longer changes them */
	original: AutomaticLogin | null;
}

/**
 * Check whether the current automatic login was set by Doorstep.
 *
 * @param contents contents of GDM's configuration file
 * @param state record of what was last applied
 * @returns whether the user is the applied one, rather than one set by someone else since
 * @throws {GLib.Error} if the contents are malformed
 */
export const ownsAutomaticLogin = (contents: string, state: AppliedState): boolean =>
	readAutomaticLoginUser(contents) === state.settings.automaticLoginUser;

// the keys that a reset has to end up with
const findOriginalAutomaticLogin = (contents: string, state: AppliedState): AutomaticLogin => {
	if (!ownsAutomaticLogin(contents, state)) {
		return readAutomaticLogin(contents);
	}
	return state.originalAutomaticLogin ?? { enable: null, user: null };
};

/**
 * Read the user that GDM logs in automatically when Doorstep does not change it.
 *
 * @param root root directory, or `/` for the live system
 * @returns name of the user, or an empty string when automatic login is off or cannot be read
 */
export const readStockAutomaticLoginUser = (root: string): string => {
	try {
		return getAutomaticLoginUser(findOriginalAutomaticLogin(readCustomConf(root), readAppliedState(root)));
	} catch {
		return '';
	}
};

/**
 * Work out how to change automatic login, without changing it yet.
 *
 * @param root root directory, or `/` for the live system
 * @param user user to log in, an empty string for nobody, or undefined to go back to the original keys
 * @param previous record of what was last applied
 * @returns new file contents and the original keys to record
 * @throws {GLib.Error} if GDM's configuration file cannot be read or is malformed
 */
export const planAutomaticLogin = (
	root: string,
	user: string | undefined,
	previous: AppliedState,
): AutomaticLoginChange => {
	if (user === undefined && previous.settings.automaticLoginUser === undefined) {
		return { contents: null, original: null };
	}
	const contents = readCustomConf(root);
	const original = findOriginalAutomaticLogin(contents, previous);
	if (user !== undefined) {
		return { contents: setAutomaticLoginUser(contents, user), original };
	}
	const isOurs = ownsAutomaticLogin(contents, previous);
	return { contents: isOurs ? restoreAutomaticLogin(contents, original) : null, original: null };
};
