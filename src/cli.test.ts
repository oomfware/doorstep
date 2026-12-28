import { describe, expect, it } from 'vitest';

import { isApplied } from './apply/plan.ts';
import { runCli } from './cli.ts';
import { saveSettings, type Settings } from './settings/settings.ts';
import { useTempDir } from './test-utils.ts';

describe('runCli', () => {
	it('returns usage errors for unknown commands and arguments', async () => {
		expect(await runCli('unknown', [])).toBe(2);
		expect(await runCli('apply', ['--unknown'])).toBe(2);
		expect(await runCli('apply', ['--settings'])).toBe(2);
		expect(await runCli('reset', ['--settings', '/tmp/settings.json'])).toBe(2);
	});

	it('fails for a missing settings file', async () => {
		const root = useTempDir();

		expect(await runCli('apply', ['--settings', `${root}/missing.json`, '--root', root])).toBe(1);
	});

	it('refreshes an alternate root', async () => {
		const root = useTempDir();

		expect(await runCli('refresh', ['--root', root])).toBe(0);
		expect(await runCli('refresh', ['--settings', '/tmp/settings.json'])).toBe(2);
	});

	it('applies and resets an alternate root', async () => {
		const root = useTempDir();
		const settingsFile = `${useTempDir()}/settings.json`;
		const settings: Settings = { backgroundColor: '#112233', backgroundType: 'color' };
		saveSettings(settings, settingsFile);

		expect(await runCli('apply', ['--settings', settingsFile, '--root', `${root}/`])).toBe(0);
		expect(isApplied(root, settings)).toBe(true);
		expect(await runCli('reset', ['--root', root])).toBe(0);
		expect(isApplied(root, {})).toBe(true);
	});
});
