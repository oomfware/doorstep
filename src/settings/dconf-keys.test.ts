import { describe, expect, it } from 'vitest';

import { isValidDconfValue, listAccentColors } from './dconf-keys.ts';
import { parseSettings } from './settings.ts';

describe('listAccentColors', () => {
	it('lists colors that are valid settings', () => {
		const colors = listAccentColors();

		expect(colors).toContain('blue');
		for (const accentColor of colors) {
			expect(parseSettings({ accentColor })).toEqual({ accentColor });
		}
	});
});

describe('isValidDconfValue', () => {
	it('rejects the dark color scheme, which is the default on the login screen', () => {
		expect(isValidDconfValue('colorScheme', 'prefer-dark')).toBe(false);
		expect(isValidDconfValue('colorScheme', 'prefer-light')).toBe(true);
	});
});
