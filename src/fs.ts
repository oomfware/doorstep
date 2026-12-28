import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

/**
 * Check whether a path exists on the local filesystem.
 *
 * @param path absolute path to check
 * @returns whether the path exists
 */
export const pathExists = (path: string): boolean => Gio.File.new_for_path(path).query_exists(null);

/**
 * Get the time a file or directory was last modified.
 *
 * @param path absolute path to inspect
 * @returns Unix time in microseconds, or null if the path does not exist
 * @throws {GLib.Error} if the path exists but cannot be inspected
 */
export const getModificationTime = (path: string): number | null => {
	if (!pathExists(path)) {
		return null;
	}
	const info = Gio.File.new_for_path(path).query_info(
		'time::modified,time::modified-usec',
		Gio.FileQueryInfoFlags.NONE,
		null,
	);
	return info.get_modification_date_time()?.to_unix_usec() ?? 0;
};

/**
 * Read a file into memory.
 *
 * @param path absolute path to read
 * @returns file contents
 * @throws {GLib.Error} if the file cannot be read
 */
export const readFile = (path: string): Uint8Array => GLib.file_get_contents(path)[1];

/**
 * Read a UTF-8 text file into memory.
 *
 * @param path absolute path to read
 * @returns decoded file contents
 * @throws {GLib.Error} if the file cannot be read
 */
export const readTextFile = (path: string): string => new TextDecoder().decode(readFile(path));

/**
 * Read a UTF-8 text file that may be missing.
 *
 * @param path absolute path to read
 * @returns decoded file contents, or null if the file does not exist
 * @throws {GLib.Error} if the file exists but cannot be read
 */
export const readTextFileIfExists = (path: string): string | null => {
	try {
		return readTextFile(path);
	} catch (error) {
		if (error instanceof GLib.Error && error.matches(GLib.file_error_quark(), GLib.FileError.NOENT)) {
			return null;
		}
		throw error;
	}
};

/**
 * Atomically write a world-readable file, creating parent directories if needed.
 *
 * @param path absolute path to write; replaced if it exists
 * @param contents bytes or text to write
 * @throws {Error} if a parent directory cannot be created
 * @throws {GLib.Error} if the file cannot be written
 */
export const writeFile = (path: string, contents: string | Uint8Array): void => {
	const directory = GLib.path_get_dirname(path);
	if (GLib.mkdir_with_parents(directory, 0o755) !== 0) {
		throw new Error(`failed to create directory '${directory}'`);
	}
	const bytes = typeof contents === 'string' ? new TextEncoder().encode(contents) : contents;
	GLib.file_set_contents_full(path, bytes, GLib.FileSetContentsFlags.CONSISTENT, 0o644);
	// the mode above is subject to the umask and ignored for existing files
	GLib.chmod(path, 0o644);
};

/**
 * Remove a file. Does nothing if it does not exist.
 *
 * @param path absolute path to remove
 * @throws {GLib.Error} if the file cannot be removed
 */
export const removeFile = (path: string): void => {
	if (pathExists(path)) {
		Gio.File.new_for_path(path).delete(null);
	}
};

/**
 * List the names in a directory.
 *
 * @param path absolute path of the directory
 * @returns names of the entries, or an empty array if the directory does not exist
 * @throws {GLib.Error} if the directory cannot be read
 */
export const listDirectory = (path: string): string[] => {
	const directory = Gio.File.new_for_path(path);
	if (!directory.query_exists(null)) {
		return [];
	}
	const names: string[] = [];
	const enumerator = directory.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
	let info;
	while ((info = enumerator.next_file(null)) !== null) {
		names.push(info.get_name());
	}
	enumerator.close(null);
	return names;
};

/**
 * Create a temporary directory that only the current user can access.
 *
 * @returns absolute path of the directory; the caller has to remove it
 * @throws {GLib.Error} if the directory cannot be created
 */
export const createTempDir = (): string => {
	const path = GLib.dir_make_tmp('doorstep-XXXXXX');
	if (path === null) {
		throw new Error('failed to create a temporary directory');
	}
	return path;
};

/**
 * Remove a file, or a directory with everything in it. Symbolic links are not followed.
 *
 * @param path absolute path to remove
 * @throws {GLib.Error} if anything cannot be removed
 */
export const removeRecursively = (path: string): void => {
	const file = Gio.File.new_for_path(path);
	const type = file.query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
	if (type === Gio.FileType.DIRECTORY) {
		for (const name of listDirectory(path)) {
			removeRecursively(`${path}/${name}`);
		}
	}
	file.delete(null);
};

/**
 * Resolve an absolute system path inside an alternate root directory.
 *
 * @param root root directory, or `/` for the live system
 * @param path absolute path on the system
 * @returns path with `root` prepended, or `path` unchanged when `root` is `/`
 */
export const pathInRoot = (root: string, path: string): string => {
	if (root === '/') {
		return path;
	}
	return `${root.replace(/\/+$/, '')}${path}`;
};
