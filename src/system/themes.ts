import GLib from 'gi://GLib';

import { listDirectory, pathExists } from '../lib/fs.ts';

const listThemes = (requiredEntry: string): string[] => {
	const dataDirs = [GLib.get_user_data_dir(), ...GLib.get_system_data_dirs()];
	const themes = new Set<string>();
	for (const dataDir of dataDirs) {
		const base = GLib.build_filenamev([dataDir, 'icons']);
		for (const name of listDirectory(base)) {
			if (pathExists(GLib.build_filenamev([base, name, requiredEntry]))) {
				themes.add(name);
			}
		}
	}
	return [...themes].toSorted((a, b) => a.localeCompare(b));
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
