import { describe, expect, it } from 'vitest';

import { toSystemKeyboard } from './keyboard.ts';

describe('toSystemKeyboard', () => {
	it('keeps variants aligned with their layouts', () => {
		const keyboard = toSystemKeyboard(
			[
				['xkb', 'us'],
				['xkb', 'de+nodeadkeys'],
				['xkb', 'fr'],
			],
			['compose:ralt', 'ctrl:nocaps'],
		);

		expect(keyboard).toEqual({
			layouts: 'us,de,fr',
			variants: ',nodeadkeys,',
			options: 'compose:ralt,ctrl:nocaps',
		});
	});

	it('skips input methods, which the login screen cannot use', () => {
		expect(
			toSystemKeyboard(
				[
					['ibus', 'mozc-jp'],
					['xkb', 'jp'],
				],
				[],
			)?.layouts,
		).toBe('jp');
		expect(toSystemKeyboard([['ibus', 'mozc-jp']], [])).toBeNull();
	});

	it('uses at most four layouts', () => {
		const sources = ['us', 'de', 'fr', 'es', 'it'].map((id) => ['xkb', id] as const);

		expect(toSystemKeyboard(sources, [])?.layouts).toBe('us,de,fr,es');
	});
});
