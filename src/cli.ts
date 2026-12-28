import GLib from 'gi://GLib';

import { chunked } from '@mary-ext/array-fns';

import { applySettings, refreshSettings, resetSettings } from './apply/apply.ts';
import { getErrorMessage } from './lib/errors.ts';
import { pathExists } from './lib/fs.ts';
import { defaultSettingsPath, loadSettings } from './settings/settings.ts';

const USAGE = `usage: doorstep [COMMAND]

Opens the settings window when run without a command.

commands:
  apply     apply saved settings to the login screen
  refresh   adapt applied settings to an updated GDM
  reset     undo everything applied by Doorstep
  help      show this help

options for apply:
  --settings FILE   settings file to load (default: ~/.config/doorstep/settings.json)

options for apply, refresh, and reset:
  --root DIR        change files under DIR instead of /, without authentication
`;

class UsageError extends Error {}

interface Options {
	settingsFile: string | null;
	root: string;
}

const parseOptions = (args: readonly string[], allowed: readonly string[]): Options => {
	const options: Options = { settingsFile: null, root: '/' };
	for (const [name, value] of chunked(args, 2)) {
		if (!allowed.includes(name)) {
			throw new UsageError(`unexpected argument '${name}'`);
		}
		if (value === undefined) {
			throw new UsageError(`option '${name}' requires a value`);
		}
		const path = GLib.canonicalize_filename(value, null);
		if (name === '--root') {
			options.root = path;
		} else {
			options.settingsFile = path;
		}
	}
	return options;
};

const runCommand = async (command: string, args: readonly string[]): Promise<void> => {
	switch (command) {
		case 'apply': {
			const { settingsFile, root } = parseOptions(args, ['--settings', '--root']);
			if (settingsFile !== null && !pathExists(settingsFile)) {
				throw new Error(`settings file '${settingsFile}' does not exist`);
			}
			await applySettings({ root, settings: loadSettings(settingsFile ?? defaultSettingsPath()) });
			break;
		}
		case 'refresh': {
			await refreshSettings(parseOptions(args, ['--root']).root);
			break;
		}
		case 'reset': {
			await resetSettings(parseOptions(args, ['--root']).root);
			break;
		}
		case 'help': {
			print(USAGE);
			break;
		}
		default: {
			throw new UsageError(`unknown command '${command}'`);
		}
	}
};

/**
 * Run a command-line command without starting the GUI.
 *
 * @param command name of the command
 * @param args arguments following the command
 * @returns a promise resolving to the process exit code
 */
export const runCli = async (command: string, args: readonly string[]): Promise<number> => {
	try {
		await runCommand(command, args);
		return 0;
	} catch (error) {
		printerr(`doorstep: ${getErrorMessage(error)}`);
		if (error instanceof UsageError) {
			printerr(USAGE);
			return 2;
		}
		return 1;
	}
};
