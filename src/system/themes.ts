import GLib from 'gi://GLib';

import { unique } from '@mary-ext/array-fns';

import { listDirectory, pathExists } from '../lib/fs.ts';

const listThemes = (requiredEntry: string): string[] => {
	const dataDirs = [GLib.get_user_data_dir(), ...GLib.get_system_data_dirs()];
	const themes = dataDirs.flatMap((dataDir) => {
		const base = GLib.build_filenamev([dataDir, 'icons']);

		return listDirectory(base).filter((name) => {
			return pathExists(GLib.build_filenamev([base, name, requiredEntry]));
		});
	});

	// oxlint-disable-next-line unicorn/no-array-sort -- local array
	return unique(themes).sort((a, b) => a.localeCompare(b));
};

/**
 * List installed icon theme names.
 *
 * @returns sorted icon theme names found in the data directories
 */
export const listIconThemes = (): string[] => listThemes('index.theme');

/**
 * List installed cursor theme names.
 *
 * @returns sorted cursor theme names found in the data directories
 */
export const listCursorThemes = (): string[] => listThemes('cursors');
