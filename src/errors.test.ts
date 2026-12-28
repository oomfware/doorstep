import { describe, expect, it } from 'vitest';

import { getErrorMessage } from './errors.ts';
import { readFile } from './fs.ts';

const catchError = (action: () => unknown): unknown => {
	try {
		action();
	} catch (error) {
		return error;
	}
	return undefined;
};

describe('getErrorMessage', () => {
	it('leaves out the type for both JavaScript and GLib errors', () => {
		expect(getErrorMessage(new TypeError('broken'))).toBe('broken');

		const message = getErrorMessage(catchError(() => readFile('/nonexistent')));
		expect(message).toContain('/nonexistent');
		expect(message).not.toContain('GLib');
	});
});
