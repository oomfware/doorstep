import { describe, expect, it } from 'vitest';

import { readStockSettings } from '../apply/stock-settings.ts';
import { readTextFile, writeFile } from '../lib/fs.ts';
import { useTempDir } from '../test-utils.ts';

import { loadSettings, parseSettings, saveSettings, type Settings } from './settings.ts';

describe('settings', () => {
	it('keeps only valid settings', () => {
		const settings = parseSettings({
			accentColor: 'purple',
			clockFormat: 'sundial',
			cursorSize: 'large',
			mouseSpeed: 4,
			textScaling: 1.25,
			acSuspendDelay: -5,
			batterySuspendDelay: 0,
			backgroundType: 'image',
			backgroundImage: 'relative.png',
			backgroundBlur: 101,
			topBarTextColor: 'red; } * { color: blue',
			topBarBackgroundColor: '#11223344',
			automaticLoginUser: 'alice\nDebug=true',
			toString: 'nonsense',
			unknown: true,
		});

		expect(settings).toEqual({
			accentColor: 'purple',
			textScaling: 1.25,
			batterySuspendDelay: 0,
			backgroundType: 'image',
			topBarBackgroundColor: '#11223344',
		});
	});

	it.each([null, 'text', 42, []])('treats %j as empty', (value) => {
		expect(parseSettings(value)).toEqual({});
	});

	it('has a stock value that is valid for every setting', () => {
		const { backgroundImage, logoImage, ...stock } = readStockSettings(useTempDir());

		expect([backgroundImage, logoImage]).toEqual(['', '']);
		expect(parseSettings(stock)).toEqual(stock);
	});

	it('round-trips through a file', () => {
		const path = `${useTempDir()}/nested/settings.json`;
		const settings: Settings = { accentColor: 'orange', welcomeMessage: 'Welcome' };

		expect(loadSettings(path)).toEqual({});
		saveSettings(settings, path);

		expect(loadSettings(path)).toEqual(settings);
		expect(readTextFile(path).endsWith('\n')).toBe(true);
	});

	it('reports invalid JSON with the file path', () => {
		const path = `${useTempDir()}/settings.json`;
		writeFile(path, '{ invalid');

		expect(() => loadSettings(path)).toThrowError(`failed to parse settings file '${path}'`);
	});
});
