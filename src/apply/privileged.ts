import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { getErrorMessage } from '../lib/errors.ts';
import { pathExists } from '../lib/fs.ts';

import { performRequest, type PerformRequestOptions } from './perform-request.ts';
import { serializeRequest } from './requests.ts';

const isRootUser = (): boolean => new Gio.Credentials().get_unix_user() === 0;

const isOwnedByRoot = (path: string): boolean =>
	Gio.File.new_for_path(path)
		.query_info('unix::uid', Gio.FileQueryInfoFlags.NONE, null)
		.get_attribute_uint32('unix::uid') === 0;

const findHelper = (): string => {
	const [bundle] = GLib.filename_from_uri(import.meta.url);
	const helper = GLib.build_filenamev([GLib.path_get_dirname(bundle), 'helper.js']);
	// anyone who can write to the helper could run code as root
	if (!pathExists(helper) || !isOwnedByRoot(helper)) {
		throw new Error('Doorstep is not installed; run scripts/install.sh as root first');
	}
	return helper;
};

const communicate = (subprocess: Gio.Subprocess, input: string): Promise<string> =>
	new Promise((resolve, reject) => {
		subprocess.communicate_utf8_async(input, null, (_subprocess, result) => {
			try {
				const [, , stderr] = subprocess.communicate_utf8_finish(result);
				resolve(stderr);
			} catch (error) {
				reject(error instanceof Error ? error : new Error(getErrorMessage(error)));
			}
		});
	});

const runHelper = async (input: string): Promise<void> => {
	const subprocess = Gio.Subprocess.new(
		['pkexec', findHelper()],
		Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDERR_PIPE,
	);
	const stderr = await communicate(subprocess, input);
	if (subprocess.get_successful()) {
		return;
	}
	const status = subprocess.get_if_exited() ? subprocess.get_exit_status() : null;
	switch (status) {
		case 126: {
			throw new Error('authentication was cancelled');
		}
		case 127: {
			throw new Error('not authorized to change the login screen');
		}
		default: {
			throw new Error(stderr.trim() || 'the privileged helper failed');
		}
	}
};

/**
 * Change the system configuration, asking for authentication if needed.
 *
 * The live system is changed through a helper started with `pkexec`, unless this process is already running
 * as root. Any other root directory is changed directly with the current user's permissions.
 *
 * @param options root directory and change to make
 * @returns a promise that resolves once the change has been made
 * @throws {Error} if Doorstep is not installed, authentication fails, or the change cannot be made
 */
export const requestChange = async (options: PerformRequestOptions): Promise<void> => {
	if (options.root === '/' && !isRootUser()) {
		await runHelper(serializeRequest(options.request));
		return;
	}
	performRequest(options);
};
