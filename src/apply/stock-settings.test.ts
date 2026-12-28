import { describe, expect, it } from 'vitest';

import { parseSettings } from '../settings/settings.ts';
import { useTempDir } from '../test-utils.ts';

import { readStockSettings } from './stock-settings.ts';

describe('readStockSettings', () => {
	it('has a stock value that is valid for every setting', () => {
		const { backgroundImage, logoImage, ...stock } = readStockSettings(useTempDir());

		expect([backgroundImage, logoImage]).toEqual(['', '']);
		expect(parseSettings(stock)).toEqual(stock);
	});
});
