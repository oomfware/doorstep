import GLib from 'gi://GLib';

import { afterEach, describe, expect, it } from 'vitest';

import { applySettings } from '../apply/apply.ts';
import { pathExists, writeFile } from '../lib/fs.ts';
import { runCommand, useTempDir, writeDconfDatabase } from '../test-utils.ts';

import { DCONF_SETTINGS_FILE } from './dconf-profile.ts';
import { readStockDconfSettings } from './dconf.ts';
import { readGreeterValue } from './greeter-values.ts';

const PROFILE_FILE = '/usr/share/dconf/profile/gdm';

afterEach(() => {
	GLib.unsetenv('GSETTINGS_SCHEMA_DIR');
});

describe('stock values', () => {
	it("come from everyone's dconf files but our own", async () => {
		const root = useTempDir();
		writeFile(`${root}${PROFILE_FILE}`, 'user-db:user\nsystem-db:local\nfile-db:/var/lib/gdm3/defaults\n');
		writeFile(`${root}/etc/dconf/db/gdm.d/01-other`, '[org/gnome/desktop/interface]\ncursor-size=48\n');
		writeDconfDatabase(`${root}/etc/dconf/db/local`, '[org/gnome/desktop/session]\nidle-delay=uint32 42\n');
		writeDconfDatabase(
			`${root}/var/lib/gdm3/defaults`,
			'[org/gnome/login-screen]\nbanner-message-enable=true\n',
		);

		await applySettings({ root, settings: { cursorSize: 96, screenBlankDelay: 7, disableUserList: true } });

		expect(pathExists(`${root}${DCONF_SETTINGS_FILE}`)).toBe(true);
		expect(readStockDconfSettings(root)).toMatchObject({
			cursorSize: 48,
			screenBlankDelay: 42,
			showWelcomeMessage: true,
			disableUserList: false,
		});
	});

	it('fall back to the schemas when a dconf file is malformed', () => {
		const root = useTempDir();
		writeFile(`${root}${PROFILE_FILE}`, 'user-db:user\nsystem-db:gdm\n');
		writeFile(`${root}/etc/dconf/db/gdm.d/01-other`, 'malformed\n');

		expect(readStockDconfSettings(root).disableUserList).toBe(false);
	});

	it('include overrides that only apply to the login screen', () => {
		const schemas = useTempDir();
		writeFile(
			`${schemas}/test.gschema.xml`,
			`<schemalist>
				<schema id="dev.oomfware.test" path="/dev/oomfware/test/">
					<key name="value" type="s"><default>'upstream'</default></key>
				</schema>
			</schemalist>`,
		);
		writeFile(
			`${schemas}/test.gschema.override`,
			"[dev.oomfware.test:GNOME-Greeter]\nvalue='greeter'\n[dev.oomfware.test:GNOME]\nvalue='session'\n",
		);
		runCommand(['glib-compile-schemas', schemas]);
		GLib.setenv('GSETTINGS_SCHEMA_DIR', schemas, true);

		expect(readGreeterValue(useTempDir(), 'dev.oomfware.test', 'value')?.deepUnpack()).toBe('greeter');
	});
});
