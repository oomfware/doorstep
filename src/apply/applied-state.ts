import GLib from 'gi://GLib';

import type { AutomaticLogin } from '../greeter/custom-conf.ts';
import { IMAGE_IDS, type ImageId } from '../greeter/images.ts';
import { pathExists, pathInRoot, readTextFile, removeFile, writeFile } from '../lib/fs.ts';
import { isRecord } from '../lib/json.ts';
import { parseSettings, type Settings } from '../settings/settings.ts';

/** Path of the record of what was last applied. */
export const APPLIED_STATE_FILE = '/etc/doorstep/applied.json';

/** Record of what was last applied. */
export interface AppliedState {
	/** applied settings, with image paths pointing at the installed copies */
	settings: Settings;
	/** SHA-256 checksums of the original images, which may have been shrunk before being installed */
	sourceChecksums: Partial<Record<ImageId, string>>;
	/** SHA-256 checksum of the installed monitor configuration, or null if none was installed */
	monitorsChecksum: string | null;
	/** SHA-256 checksum of the generated dconf profile, or null if there is none */
	profileChecksum: string | null;
	/** automatic login keys from before Doorstep changed them, or null if it did not */
	originalAutomaticLogin: AutomaticLogin | null;
}

/**
 * Read the record of what was last applied.
 *
 * @param root root directory, or `/` for the live system
 * @returns the record, or an empty one if it is missing or unreadable
 */
export const readAppliedState = (root: string): AppliedState => {
	const state: AppliedState = {
		settings: {},
		sourceChecksums: {},
		monitorsChecksum: null,
		profileChecksum: null,
		originalAutomaticLogin: null,
	};
	let parsed: unknown;
	try {
		parsed = JSON.parse(readTextFile(pathInRoot(root, APPLIED_STATE_FILE)));
	} catch {
		return state;
	}
	if (!isRecord(parsed)) {
		return state;
	}
	state.settings = parseSettings(parsed.settings);
	if (typeof parsed.monitorsChecksum === 'string') {
		state.monitorsChecksum = parsed.monitorsChecksum;
	}
	if (typeof parsed.profileChecksum === 'string') {
		state.profileChecksum = parsed.profileChecksum;
	}
	if (isRecord(parsed.originalAutomaticLogin)) {
		const { enable, user } = parsed.originalAutomaticLogin;
		state.originalAutomaticLogin = {
			enable: typeof enable === 'string' ? enable : null,
			user: typeof user === 'string' ? user : null,
		};
	}
	for (const image of IMAGE_IDS) {
		const checksum = isRecord(parsed.sourceChecksums) ? parsed.sourceChecksums[image] : undefined;
		if (typeof checksum === 'string') {
			state.sourceChecksums[image] = checksum;
		}
	}
	return state;
};

/**
 * Write the record of what was last applied.
 *
 * If nothing is, removes the record instead, along with its directory if that is empty.
 *
 * @param root root directory, or `/` for the live system
 * @param state record to write
 * @throws {Error} if the directory cannot be created
 * @throws {GLib.Error} if the record cannot be written or removed
 */
export const writeAppliedState = (root: string, state: AppliedState): void => {
	const path = pathInRoot(root, APPLIED_STATE_FILE);
	if (Object.keys(state.settings).length > 0 || state.monitorsChecksum !== null) {
		writeFile(path, `${JSON.stringify(state, null, '\t')}\n`);
		return;
	}
	removeFile(path);
	const directory = GLib.path_get_dirname(path);
	if (pathExists(directory)) {
		// fails if someone else put files there, which is fine
		GLib.rmdir(directory);
	}
};
