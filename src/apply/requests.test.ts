import { describe, expect, it } from 'vitest';

import { parseRequest, serializeRequest } from './requests.ts';

describe('requests', () => {
	it('round-trips binary data', () => {
		const data = Uint8Array.from({ length: 256 }, (_, index) => index);
		const request = {
			type: 'apply',
			settings: { accentColor: 'red' },
			images: { logo: { sourceChecksum: 'ab'.repeat(32), data } },
		} as const;

		expect(parseRequest(serializeRequest(request))).toEqual(request);
	});

	it('drops invalid settings and rejects unknown requests', () => {
		expect(parseRequest('{"type":"apply","settings":{"topBarTextColor":"}"},"images":{"other":{}}}')).toEqual(
			{ type: 'apply', settings: {}, images: {} },
		);
		expect(() => parseRequest('{"type":"run"}')).toThrowError('malformed request');
		expect(() => parseRequest('[]')).toThrowError('malformed request');
	});

	it.each([
		{ type: 'apply' },
		{ type: 'apply', settings: {} },
		{ type: 'apply', settings: [], images: {} },
		{ type: 'apply', settings: {}, images: null },
	])('rejects the incomplete request %j', (request) => {
		expect(() => parseRequest(JSON.stringify(request))).toThrowError('malformed request');
	});

	it.each(['refresh', 'reset'])('ignores anything else in a %s request', (type) => {
		expect(parseRequest(JSON.stringify({ type, root: '/tmp', path: '/etc/shadow' }))).toEqual({ type });
	});

	it('rejects other files as a monitor configuration', () => {
		const parse = (contents: unknown) => parseRequest(JSON.stringify({ type: 'install-monitors', contents }));

		expect(parse('<monitors version="2"/>')).toMatchObject({ type: 'install-monitors' });
		expect(() => parse('root:x:0:0')).toThrowError('malformed request');
		expect(() => parse(1)).toThrowError('malformed request');
	});

	it('drops images with a malformed checksum', () => {
		const images = { logo: { sourceChecksum: 'abc', data: '' } };

		expect(parseRequest(JSON.stringify({ type: 'apply', settings: {}, images }))).toEqual({
			type: 'apply',
			settings: {},
			images: {},
		});
	});
});
