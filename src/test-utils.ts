import Gio from 'gi://Gio';

import { afterEach } from 'vitest';

import { createTempDir, readFile, removeRecursively, writeFile } from './lib/fs.ts';

const tempDirs: string[] = [];

afterEach(() => {
	for (const path of tempDirs.splice(0)) {
		removeRecursively(path);
	}
});

/**
 * Create a temporary directory that is removed after the current test.
 *
 * @returns absolute path of the temporary directory
 */
export const useTempDir = (): string => {
	const path = createTempDir();
	tempDirs.push(path);
	return path;
};

/**
 * Run a command and wait for it to finish.
 *
 * @param argv command with its arguments
 * @throws {Error} if the command fails or prints any errors
 */
export const runCommand = (argv: string[]): void => {
	const subprocess = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDERR_PIPE);
	const [, , stderr] = subprocess.communicate_utf8(null, null);
	if (!subprocess.get_successful() || stderr !== '') {
		throw new Error(`'${argv.join(' ')}' failed: ${stderr}`);
	}
};

/**
 * Create a dconf database.
 *
 * @param database absolute path of the database to write
 * @param contents dconf keyfile contents
 * @throws {Error} if dconf does not accept the contents
 */
export const writeDconfDatabase = (database: string, contents: string): void => {
	const directory = useTempDir();
	writeFile(`${directory}/db.d/settings`, contents);
	runCommand(['dconf', 'compile', `${directory}/db`, `${directory}/db.d`]);
	writeFile(database, readFile(`${directory}/db`));
};
