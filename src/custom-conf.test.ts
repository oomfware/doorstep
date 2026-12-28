import { describe, expect, it } from 'vitest';

import {
	readAutomaticLogin,
	readAutomaticLoginUser,
	restoreAutomaticLogin,
	setAutomaticLoginUser,
} from './custom-conf.ts';

const EXISTING = [
	'# GDM configuration storage',
	'',
	'[daemon]',
	'# keep this commént',
	'WaylandEnable=false',
	'',
	'[security]',
	'',
	'[debug]',
	'# Uncomment the line below to turn on debugging',
	'#Enable=true',
	'',
].join('\n');

describe('automatic login', () => {
	it('restores the original file', () => {
		const enabled = setAutomaticLoginUser(EXISTING, 'alice');

		expect(enabled).toContain('# keep this commént\nWaylandEnable=false');
		expect(readAutomaticLoginUser(enabled)).toBe('alice');
		expect(restoreAutomaticLogin(enabled, readAutomaticLogin(EXISTING))).toBe(EXISTING);
	});

	it('creates a configuration from nothing', () => {
		expect(readAutomaticLoginUser(setAutomaticLoginUser('', 'alice'))).toBe('alice');
	});

	it('replaces another user', () => {
		const contents = setAutomaticLoginUser(setAutomaticLoginUser(EXISTING, 'alice'), 'bob');

		expect(contents.match(/^AutomaticLogin=/gm)).toHaveLength(1);
		expect(readAutomaticLoginUser(contents)).toBe('bob');
	});

	it('turns off and restores automatic login that was set up by someone else', () => {
		const original = '[daemon]\nAutomaticLoginEnable=True\nAutomaticLogin=alice\n';
		const disabled = setAutomaticLoginUser(original, '');

		expect(readAutomaticLoginUser(disabled)).toBe('');
		expect(restoreAutomaticLogin(disabled, readAutomaticLogin(original))).toBe(original);
	});

	it.each(['true', 'True', 'TRUE', '1'])('is on when the enable key is %s, like in GDM', (value) => {
		const contents = `[daemon]\nAutomaticLoginEnable=${value}\nAutomaticLogin=alice\n`;

		expect(readAutomaticLoginUser(contents)).toBe('alice');
	});

	it('writes names as they are, since GDM does not unescape them', () => {
		const contents = setAutomaticLoginUser('', 'CORP\\alice');

		expect(contents).toContain('AutomaticLogin=CORP\\alice\n');
		expect(readAutomaticLoginUser(contents)).toBe('CORP\\alice');
	});

	it('is off without the enable key', () => {
		expect(readAutomaticLoginUser('')).toBe('');
		expect(readAutomaticLoginUser('[daemon]\nAutomaticLogin=alice\n')).toBe('');
		expect(readAutomaticLoginUser('[daemon]\nAutomaticLoginEnable=false\nAutomaticLogin=alice\n')).toBe('');
	});

	it('refuses to touch a malformed file', () => {
		expect(() => setAutomaticLoginUser('not a key file\n', 'alice')).toThrow();
	});
});
