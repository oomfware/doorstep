import { describe, expect, it } from 'vitest';

import { listAccentColors } from './dconf-keys.ts';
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

describe('DCONF_SCHEMAS', () => {
	it('rejects the dark color scheme, which is the default on the login screen', () => {
		expect(parseSettings({ colorScheme: 'prefer-dark' })).toEqual({});
		expect(parseSettings({ colorScheme: 'prefer-light' })).toEqual({ colorScheme: 'prefer-light' });
	});
});
