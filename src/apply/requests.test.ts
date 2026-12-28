import { describe, expect, it } from 'vitest';

import { parseRequest, serializeRequest } from './requests.ts';

describe('requests', () => {
	it('round-trips binary data', () => {
		const data = Uint8Array.from({ length: 256 }, (_, index) => index);
		const request = {
			type: 'apply',
			settings: { accentColor: 'red' },
			images: { logo: { sourceChecksum: 'abc', data } },
		} as const;

		expect(parseRequest(serializeRequest(request))).toEqual(request);
	});

	it('drops invalid settings and rejects unknown requests', () => {
		expect(parseRequest('{"type":"apply","settings":{"topBarTextColor":"}"},"images":{"other":{}}}')).toEqual(
			{ type: 'apply', settings: {}, images: {} },
		);
		expect(() => parseRequest('{"type":"run"}')).toThrowError('unknown request');
		expect(() => parseRequest('[]')).toThrowError('malformed request');
	});
});
