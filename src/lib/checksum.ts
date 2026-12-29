import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as v from 'valibot';

import { readFile } from './fs.ts';

/**
 * Compute the checksum used to recognize files.
 *
 * @param contents bytes or text of the file
 * @returns hexadecimal SHA-256 checksum
 * @throws {Error} if the checksum cannot be computed
 */
export const computeChecksum = (contents: string | Uint8Array): string => {
	const data = typeof contents === 'string' ? new TextEncoder().encode(contents) : contents;
	const checksum = GLib.compute_checksum_for_data(GLib.ChecksumType.SHA256, data);
	if (checksum === null) {
		throw new Error('failed to compute checksum');
	}
	return checksum;
};

/** Schema for text with the format of a {@link computeChecksum} result. */
export const ChecksumSchema = v.pipe(v.string(), v.regex(/^[0-9a-f]{64}$/));

// the settings window compares images after every change, so avoid hashing unchanged files again
const checksumCache = new Map<string, { version: string; checksum: string }>();

/**
 * Compute the checksum of a file, remembering it for as long as the file is unchanged.
 *
 * @param path absolute path of the file
 * @returns hexadecimal SHA-256 checksum
 * @throws {Error} if the checksum cannot be computed
 * @throws {GLib.Error} if the file cannot be read
 */
export const computeFileChecksum = (path: string): string => {
	const info = Gio.File.new_for_path(path).query_info(
		'standard::size,time::modified,time::modified-usec',
		Gio.FileQueryInfoFlags.NONE,
		null,
	);
	const modified = info.get_modification_date_time()?.to_unix_usec() ?? 0;
	const version = `${info.get_size()}-${modified}`;
	const cached = checksumCache.get(path);
	if (cached?.version === version) {
		return cached.checksum;
	}
	const checksum = computeChecksum(readFile(path));
	checksumCache.set(path, { version, checksum });
	return checksum;
};
