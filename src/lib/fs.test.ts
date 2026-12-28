import { describe, expect, it } from 'vitest';

import { useTempDir } from '../test-utils.ts';

import { listDirectory, pathExists, pathInRoot, readTextFile, removeFile, writeFile } from './fs.ts';

describe('pathInRoot', () => {
	it('leaves paths unchanged for the live root', () => {
		expect(pathInRoot('/', '/etc/gdm/custom.conf')).toBe('/etc/gdm/custom.conf');
	});

	it('prefixes paths for an alternate root', () => {
		expect(pathInRoot('/tmp/stage/', '/etc/gdm/custom.conf')).toBe('/tmp/stage/etc/gdm/custom.conf');
	});
});

describe('filesystem helpers', () => {
	it('writes, replaces, lists, and removes files', () => {
		const directory = `${useTempDir()}/nested`;
		const path = `${directory}/file.txt`;

		expect(listDirectory(directory)).toEqual([]);
		writeFile(path, 'first, longer contents');
		writeFile(path, 'sécond');
		expect(readTextFile(path)).toBe('sécond');
		expect(listDirectory(directory)).toEqual(['file.txt']);

		removeFile(path);
		expect(pathExists(path)).toBe(false);
		expect(() => removeFile(path)).not.toThrow();
	});
});
