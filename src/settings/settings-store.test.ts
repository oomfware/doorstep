import { describe, expect, it, vi } from 'vitest';

import { readStockSettings } from '../apply/stock-settings.ts';
import { useTempDir } from '../test-utils.ts';

import { SettingsStore } from './settings-store.ts';

describe('SettingsStore', () => {
	const stock = { ...readStockSettings(useTempDir()), cursorSize: 24, clockShowDate: true };

	it('falls back to stock values and stores only changes', () => {
		const store = new SettingsStore(stock, {});
		const cursorSize = store.access('cursorSize');

		expect(cursorSize.get()).toBe(24);
		expect(cursorSize.isChanged()).toBe(false);

		cursorSize.set(32);
		expect(cursorSize.get()).toBe(32);
		expect(store.current).toEqual({ cursorSize: 32 });

		cursorSize.set(24);
		expect(store.current).toEqual({});
	});

	it('resets a setting without touching the others', () => {
		const store = new SettingsStore(stock, { cursorSize: 32, clockShowDate: false });

		store.access('clockShowDate').reset();

		expect(store.current).toEqual({ cursorSize: 32 });
	});

	it('notifies subscribers about actual changes only', () => {
		const store = new SettingsStore(stock, {});
		const callback = vi.fn();
		store.subscribe(callback);

		store.access('cursorSize').set(24);
		expect(callback).not.toHaveBeenCalled();
		store.access('cursorSize').set(48);
		expect(callback).toHaveBeenCalledTimes(1);
	});

	it('merges settings, dropping those that match stock', () => {
		const store = new SettingsStore(stock, { cursorSize: 32, accentColor: 'red' });

		store.merge({ cursorSize: 24, clockShowDate: false });

		expect(store.current).toEqual({ accentColor: 'red', clockShowDate: false });
	});
});
