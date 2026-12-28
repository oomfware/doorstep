import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import { describe, expect, it } from 'vitest';

import { readSessionSettings } from './session-settings.ts';

GLib.setenv('GSETTINGS_BACKEND', 'memory', true);

describe('readSessionSettings', () => {
	it('reads desktop settings but nothing specific to the login screen', () => {
		const settings = (schemaId: string) => new Gio.Settings({ schemaId });
		settings('org.gnome.desktop.interface').set_string('accent-color', 'purple');
		settings('org.gnome.desktop.session').set_uint('idle-delay', 120);
		settings('org.gnome.settings-daemon.plugins.power').set_string('sleep-inactive-ac-type', 'nothing');
		settings('org.gnome.login-screen').set_boolean('disable-user-list', true);

		const session = readSessionSettings();

		expect(session.accentColor).toBe('purple');
		expect(session.screenBlankDelay).toBe(120);
		expect(session.acSuspendDelay).toBe(0);
		expect(session).not.toHaveProperty('disableUserList');
	});

	it('treats a dark session like the default, which is dark on the login screen', () => {
		new Gio.Settings({ schemaId: 'org.gnome.desktop.interface' }).set_string('color-scheme', 'prefer-dark');

		expect(readSessionSettings().colorScheme).toBe('default');
	});
});
