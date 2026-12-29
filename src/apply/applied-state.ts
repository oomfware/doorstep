import GLib from 'gi://GLib';

import * as v from 'valibot';

import { IMAGE_IDS } from '../greeter/images.ts';
import { pathExists, pathInRoot, readTextFile, removeFile, writeFile } from '../lib/fs.ts';
import { isRecord } from '../lib/json.ts';
import { validEntries } from '../lib/schemas.ts';
import { LenientSettingsSchema } from '../settings/settings.ts';

/** Path of the record of what was last applied. */
export const APPLIED_STATE_FILE = '/etc/doorstep/applied.json';

const NullableStringSchema = v.fallback(v.nullable(v.string()), null);

const AutomaticLoginSchema = v.object({ enable: NullableStringSchema, user: NullableStringSchema });

// older versions recorded less, and a damaged record must not get in the way of a reset
const AppliedStateSchema = v.object({
	/** applied settings, with image paths pointing at the installed copies */
	settings: LenientSettingsSchema,
	/** SHA-256 checksums of the original images, which may have been shrunk before being installed */
	sourceChecksums: v.fallback(validEntries(v.entriesFromList(IMAGE_IDS, v.string())), {}),
	/** SHA-256 checksum of the installed monitor configuration, or null if none was installed */
	monitorsChecksum: NullableStringSchema,
	/** SHA-256 checksum of the generated dconf profile, or null if there is none */
	profileChecksum: NullableStringSchema,
	/** automatic login keys from before Doorstep changed them, or null if it did not */
	originalAutomaticLogin: v.fallback(v.nullable(AutomaticLoginSchema), null),
});

/** Record of what was last applied. */
export type AppliedState = v.InferOutput<typeof AppliedStateSchema>;

const readRecord = (root: string): Record<string, unknown> | null => {
	try {
		const parsed: unknown = JSON.parse(readTextFile(pathInRoot(root, APPLIED_STATE_FILE)));
		return isRecord(parsed) ? parsed : null;
	} catch {
		return null;
	}
};

const writeRecord = (root: string, record: object): void =>
	writeFile(pathInRoot(root, APPLIED_STATE_FILE), `${JSON.stringify(record, null, '\t')}\n`);

/**
 * Read the record of what was last applied.
 *
 * @param root root directory, or `/` for the live system
 * @returns the record, or an empty one if it is missing or unreadable
 */
export const readAppliedState = (root: string): AppliedState =>
	v.parse(AppliedStateSchema, readRecord(root) ?? {});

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
	if (Object.keys(state.settings).length > 0 || state.monitorsChecksum !== null) {
		writeRecord(root, state);
		return;
	}
	const path = pathInRoot(root, APPLIED_STATE_FILE);
	removeFile(path);
	const directory = GLib.path_get_dirname(path);
	if (pathExists(directory)) {
		// fails if someone else put files there, which is fine
		GLib.rmdir(directory);
	}
};

/**
 * Update only the dconf profile's checksum in the record of what was last applied.
 *
 * Does nothing if there is no readable record. Settings are kept even if the installed GNOME version does not
 * know them, so this is safe to use while the system is being updated.
 *
 * @param root root directory, or `/` for the live system
 * @param update function that receives the recorded checksum and returns the one to record, either of which
 *   is null if there is no generated profile
 * @throws {GLib.Error} if the record cannot be written
 */
export const updateProfileChecksum = (
	root: string,
	update: (checksum: string | null) => string | null,
): void => {
	const record = readRecord(root);
	if (record === null) {
		return;
	}
	const checksum = v.parse(NullableStringSchema, record.profileChecksum);
	const updated = update(checksum);
	if (updated !== checksum) {
		writeRecord(root, { ...record, profileChecksum: updated });
	}
};
