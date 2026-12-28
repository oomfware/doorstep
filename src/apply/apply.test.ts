import { describe, expect, it } from 'vitest';

import { readAutomaticLoginUser } from '../greeter/custom-conf.ts';
import { DCONF_PROFILE_FILE, DCONF_SETTINGS_FILE } from '../greeter/dconf-profile.ts';
import { GREETER_CONFIG_FILE, GREETER_STYLESHEET_FILE } from '../greeter/extension.ts';
import { BACKGROUND_FILE, LOGO_FILE } from '../greeter/images.ts';
import { MONITORS_FILE } from '../greeter/monitors.ts';
import { listDirectory, pathExists, readTextFile, removeFile, writeFile } from '../lib/fs.ts';
import type { Settings } from '../settings/settings.ts';
import { useTempDir } from '../test-utils.ts';

import { APPLIED_STATE_FILE, readAppliedState, updateProfileChecksum } from './applied-state.ts';
import { applyMonitors, applySettings, refreshSettings, resetSettings } from './apply.ts';
import { readStockAutomaticLoginUser } from './automatic-login.ts';
import { isApplied } from './plan.ts';

const UPSTREAM_PROFILE_FILE = '/usr/share/dconf/profile/gdm';
const CUSTOM_CONF_FILE = '/etc/gdm/custom.conf';
const CUSTOM_CONF = '# mine\n\n[daemon]\nWaylandEnable=false\n';

const createSettings = (directory: string): Settings => {
	writeFile(`${directory}/background.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>');
	writeFile(`${directory}/logo.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>');
	return {
		accentColor: 'purple',
		automaticLoginUser: 'alice',
		backgroundBlur: 20,
		backgroundImage: `${directory}/background.svg`,
		backgroundType: 'image',
		logoImage: `${directory}/logo.svg`,
		logoType: 'image',
		topBarTextColor: '#ff0000',
	};
};

describe('applySettings', () => {
	it('considers empty settings applied on a stock system', () => {
		expect(isApplied(useTempDir(), {})).toBe(true);
	});

	it('installs everything and recognizes it as applied', async () => {
		const root = useTempDir();
		const settings = createSettings(useTempDir());
		writeFile(`${root}${CUSTOM_CONF_FILE}`, CUSTOM_CONF);
		expect(isApplied(root, settings)).toBe(false);

		await applySettings({ root, settings });

		expect(isApplied(root, settings)).toBe(true);
		expect(readTextFile(`${root}${DCONF_SETTINGS_FILE}`)).toContain("accent-color='purple'");
		expect(readTextFile(`${root}${DCONF_PROFILE_FILE}`)).toBe(
			'user-db:user\nsystem-db:gdm\nfile-db:/usr/share/gdm/greeter-dconf-defaults\n',
		);
		expect(readTextFile(`${root}${BACKGROUND_FILE}`)).toContain('width="8"');
		expect(readTextFile(`${root}${LOGO_FILE}`)).toContain('width="4"');
		const customConf = readTextFile(`${root}${CUSTOM_CONF_FILE}`);
		expect(customConf).toContain('WaylandEnable=false');
		expect(readAutomaticLoginUser(customConf)).toBe('alice');
	});

	it('leaves nothing behind after a reset', async () => {
		const root = useTempDir();
		writeFile(`${root}${CUSTOM_CONF_FILE}`, CUSTOM_CONF);
		await applySettings({ root, settings: createSettings(useTempDir()) });

		await resetSettings(root);

		expect(isApplied(root, {})).toBe(true);
		expect(readTextFile(`${root}${CUSTOM_CONF_FILE}`)).toBe(CUSTOM_CONF);
		expect(listDirectory(`${root}/etc`).toSorted()).toEqual(['dconf', 'gdm']);
		expect(listDirectory(`${root}/etc/dconf/db`)).toEqual([]);
		expect(listDirectory(`${root}/etc/dconf/profile`)).toEqual([]);
	});

	it('removes files that are no longer needed', async () => {
		const root = useTempDir();
		await applySettings({ root, settings: createSettings(useTempDir()) });

		await applySettings({ root, settings: { accentColor: 'red' } });

		for (const file of [BACKGROUND_FILE, LOGO_FILE, GREETER_CONFIG_FILE, GREETER_STYLESHEET_FILE]) {
			expect(pathExists(`${root}${file}`)).toBe(false);
		}
		expect(readAutomaticLoginUser(readTextFile(`${root}${CUSTOM_CONF_FILE}`))).toBe('');
	});

	it('ignores welcome message options while the message is hidden', async () => {
		const root = useTempDir();
		const settings: Settings = { showWelcomeMessage: false, enlargeWelcomeMessage: true };

		await applySettings({ root, settings });

		expect(pathExists(`${root}${GREETER_STYLESHEET_FILE}`)).toBe(false);
		expect(isApplied(root, settings)).toBe(true);
		await applySettings({ root, settings: { ...settings, showWelcomeMessage: true } });
		expect(pathExists(`${root}${GREETER_STYLESHEET_FILE}`)).toBe(true);
	});

	it('notices changed images and files edited by someone else', async () => {
		const root = useTempDir();
		const settings = createSettings(useTempDir());
		await applySettings({ root, settings });

		writeFile(settings.logoImage ?? '', '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>');
		expect(isApplied(root, settings)).toBe(false);
		await applySettings({ root, settings });
		expect(isApplied(root, settings)).toBe(true);

		writeFile(`${root}${DCONF_SETTINGS_FILE}`, '# edited\n');
		expect(isApplied(root, settings)).toBe(false);
	});

	it('keeps installed images after reverting, even if the originals are gone', async () => {
		const root = useTempDir();
		const settings = createSettings(useTempDir());
		await applySettings({ root, settings });
		removeFile(settings.backgroundImage ?? '');
		removeFile(settings.logoImage ?? '');

		const reverted = readAppliedState(root).settings;
		expect(isApplied(root, reverted)).toBe(true);
		await applySettings({ root, settings: { ...reverted, backgroundBlur: 40 } });

		expect(readTextFile(`${root}${BACKGROUND_FILE}`)).toContain('width="8"');
	});

	it('rejects missing images before changing anything', async () => {
		const root = useTempDir();

		await expect(
			applySettings({ root, settings: { logoType: 'image', logoImage: '/nonexistent.png' } }),
		).rejects.toThrowError('does not exist');
		await expect(applySettings({ root, settings: { backgroundType: 'image' } })).rejects.toThrowError(
			'no background image is chosen',
		);
		expect(listDirectory(root)).toEqual([]);
	});

	it.each(['/etc/gdm/custom.conf', '/etc/gdm3/custom.conf', '/etc/gdm3/daemon.conf'])(
		'sets automatic login in %s',
		async (file) => {
			const root = useTempDir();
			const settings: Settings = { automaticLoginUser: 'alice' };
			writeFile(`${root}${file}`, CUSTOM_CONF);

			await applySettings({ root, settings });

			expect(readAutomaticLoginUser(readTextFile(`${root}${file}`))).toBe('alice');
			expect(isApplied(root, settings)).toBe(true);
			await resetSettings(root);
			expect(readTextFile(`${root}${file}`)).toBe(CUSTOM_CONF);
		},
	);

	it('leaves automatic login alone if it was set up by someone else', async () => {
		const root = useTempDir();
		const contents = '[daemon]\nAutomaticLoginEnable=true\nAutomaticLogin=bob\n';
		writeFile(`${root}${CUSTOM_CONF_FILE}`, contents);

		await applySettings({ root, settings: { accentColor: 'red' } });
		await resetSettings(root);

		expect(readTextFile(`${root}${CUSTOM_CONF_FILE}`)).toBe(contents);
	});

	it.each(['', 'alice', 'carol'])(
		'restores existing automatic login after changing it to %j',
		async (user) => {
			const root = useTempDir();
			const contents = '[daemon]\nAutomaticLoginEnable=True\nAutomaticLogin=bob\n';
			writeFile(`${root}${CUSTOM_CONF_FILE}`, contents);
			expect(readStockAutomaticLoginUser(root)).toBe('bob');

			await applySettings({ root, settings: { automaticLoginUser: 'alice' } });
			await applySettings({ root, settings: { automaticLoginUser: user } });

			expect(readAutomaticLoginUser(readTextFile(`${root}${CUSTOM_CONF_FILE}`))).toBe(user);
			expect(isApplied(root, { automaticLoginUser: user })).toBe(true);
			expect(readStockAutomaticLoginUser(root)).toBe('bob');
			await resetSettings(root);
			expect(readTextFile(`${root}${CUSTOM_CONF_FILE}`)).toBe(contents);
		},
	);

	it('keeps automatic login changed by someone else after applying', async () => {
		const root = useTempDir();
		const contents = '[daemon]\nAutomaticLoginEnable=true\nAutomaticLogin=carol\n';
		await applySettings({ root, settings: { automaticLoginUser: 'alice' } });
		writeFile(`${root}${CUSTOM_CONF_FILE}`, contents);

		expect(readStockAutomaticLoginUser(root)).toBe('carol');
		await resetSettings(root);

		expect(readTextFile(`${root}${CUSTOM_CONF_FILE}`)).toBe(contents);
	});

	it('changes nothing if the GDM configuration is malformed', async () => {
		const root = useTempDir();
		writeFile(`${root}${CUSTOM_CONF_FILE}`, 'malformed\n');

		await expect(applySettings({ root, settings: { automaticLoginUser: 'alice' } })).rejects.toThrow();

		expect(listDirectory(`${root}/etc`)).toEqual(['gdm']);
	});

	it('can be repeated or reset after the dconf database fails to compile', async () => {
		const root = useTempDir();
		const settings: Settings = { accentColor: 'red' };
		const otherFile = `${root}/etc/dconf/db/gdm.d/00-other`;
		writeFile(otherFile, 'malformed\n');

		await expect(applySettings({ root, settings })).rejects.toThrowError('failed to compile');
		expect(isApplied(root, settings)).toBe(false);
		await expect(resetSettings(root)).rejects.toThrowError('failed to compile');
		expect(pathExists(`${root}${APPLIED_STATE_FILE}`)).toBe(false);

		writeFile(otherFile, '[org/gnome/login-screen]\n');
		await applySettings({ root, settings });
		expect(isApplied(root, settings)).toBe(true);
	});

	it('is not affected by other dconf databases', async () => {
		const root = useTempDir();
		writeFile(`${root}/etc/dconf/db/local.d/00-other`, 'malformed\n');

		await applySettings({ root, settings: { accentColor: 'red' } });

		expect(isApplied(root, { accentColor: 'red' })).toBe(true);
	});

	it("uses Fedora's profile as is, and leaves its directories in place", async () => {
		const root = useTempDir();
		writeFile(
			`${root}${UPSTREAM_PROFILE_FILE}`,
			'user-db:user\nsystem-db:gdm\nsystem-db:local\nfile-db:/usr/share/gdm/greeter-dconf-defaults\n',
		);
		writeFile(`${root}/etc/dconf/db/gdm.d/locks/placeholder`, '');
		removeFile(`${root}/etc/dconf/db/gdm.d/locks/placeholder`);
		expect(isApplied(root, {})).toBe(true);

		await applySettings({ root, settings: { accentColor: 'red' } });

		expect(isApplied(root, { accentColor: 'red' })).toBe(true);
		expect(pathExists(`${root}${DCONF_PROFILE_FILE}`)).toBe(false);
		await resetSettings(root);
		expect(isApplied(root, {})).toBe(true);
		expect(listDirectory(`${root}/etc/dconf/db/gdm.d`)).toEqual(['locks']);
	});

	it("adds the database to another tool's profile, and leaves it there", async () => {
		const root = useTempDir();
		const settings: Settings = { accentColor: 'red' };
		writeFile(`${root}${DCONF_PROFILE_FILE}`, 'user-db:user\nsystem-db:mine\n');
		expect(isApplied(root, settings)).toBe(false);

		await applySettings({ root, settings });
		expect(isApplied(root, settings)).toBe(true);
		await resetSettings(root);

		expect(readTextFile(`${root}${DCONF_PROFILE_FILE}`)).toBe(
			'user-db:user\nsystem-db:gdm\nsystem-db:mine\n',
		);
	});

	it("keeps another tool's dconf files and profile", async () => {
		const root = useTempDir();
		const profile = 'user-db:user\nfile-db:/usr/share/gdm/greeter-dconf-defaults\nsystem-db:gdm\n';
		writeFile(`${root}${DCONF_PROFILE_FILE}`, profile);
		writeFile(`${root}/etc/dconf/db/gdm.d/01_gdm-config`, '[org/gnome/login-screen]\n');

		await applySettings({ root, settings: { accentColor: 'red' } });
		await resetSettings(root);

		expect(readTextFile(`${root}${DCONF_PROFILE_FILE}`)).toBe(profile);
		expect(listDirectory(`${root}/etc/dconf/db/gdm.d`)).toEqual(['01_gdm-config']);
	});
});

describe('updates to GDM', () => {
	const OLD_UPSTREAM = 'user-db:user\nfile-db:/usr/share/gdm/greeter-dconf-defaults\n';
	const NEW_UPSTREAM = 'user-db:user\nfile-db:/usr/share/gdm/moved-defaults\n';
	const NEW_PROFILE = 'user-db:user\nsystem-db:gdm\nfile-db:/usr/share/gdm/moved-defaults\n';
	const settings: Settings = { accentColor: 'red' };

	const applyBeforeUpdate = async (): Promise<string> => {
		const root = useTempDir();
		writeFile(`${root}${UPSTREAM_PROFILE_FILE}`, OLD_UPSTREAM);
		await applySettings({ root, settings });
		return root;
	};

	it.each([
		['refreshing', refreshSettings],
		['applying again', (root: string) => applySettings({ root, settings })],
	])('follows a changed profile when %s', async (_name, update) => {
		const root = await applyBeforeUpdate();
		writeFile(`${root}${UPSTREAM_PROFILE_FILE}`, NEW_UPSTREAM);
		expect(isApplied(root, settings)).toBe(false);

		await update(root);

		expect(readTextFile(`${root}${DCONF_PROFILE_FILE}`)).toBe(NEW_PROFILE);
		expect(isApplied(root, settings)).toBe(true);
		await resetSettings(root);
		expect(pathExists(`${root}${DCONF_PROFILE_FILE}`)).toBe(false);
	});

	it('removes an outdated profile on a reset', async () => {
		const root = await applyBeforeUpdate();
		writeFile(`${root}${UPSTREAM_PROFILE_FILE}`, NEW_UPSTREAM);

		await resetSettings(root);

		expect(pathExists(`${root}${DCONF_PROFILE_FILE}`)).toBe(false);
		expect(pathExists(`${root}${APPLIED_STATE_FILE}`)).toBe(false);
	});

	it('updates the profile on a reset if another tool still needs it', async () => {
		const root = await applyBeforeUpdate();
		writeFile(`${root}/etc/dconf/db/gdm.d/01_gdm-config`, '[org/gnome/login-screen]\n');
		writeFile(`${root}${UPSTREAM_PROFILE_FILE}`, NEW_UPSTREAM);

		await resetSettings(root);

		expect(readTextFile(`${root}${DCONF_PROFILE_FILE}`)).toBe(NEW_PROFILE);
	});

	it('drops the override once GDM reads the database itself', async () => {
		const root = await applyBeforeUpdate();
		writeFile(`${root}${UPSTREAM_PROFILE_FILE}`, NEW_PROFILE);

		await refreshSettings(root);

		expect(pathExists(`${root}${DCONF_PROFILE_FILE}`)).toBe(false);
		expect(isApplied(root, settings)).toBe(true);
	});

	it('changes nothing if the profile is gone, and can still be reset', async () => {
		const root = await applyBeforeUpdate();
		const profile = readTextFile(`${root}${DCONF_PROFILE_FILE}`);
		const state = readTextFile(`${root}${APPLIED_STATE_FILE}`);
		removeFile(`${root}${UPSTREAM_PROFILE_FILE}`);

		await expect(refreshSettings(root)).rejects.toThrowError('is missing');

		expect(readTextFile(`${root}${DCONF_PROFILE_FILE}`)).toBe(profile);
		expect(readTextFile(`${root}${APPLIED_STATE_FILE}`)).toBe(state);
		await resetSettings(root);
		expect(pathExists(`${root}${DCONF_PROFILE_FILE}`)).toBe(false);
	});

	it.each([
		['edited since', 'user-db:user\nsystem-db:gdm\nsystem-db:mine\n'],
		['without the database', 'user-db:user\n'],
	])('leaves a profile %s alone', async (_name, profile) => {
		const root = await applyBeforeUpdate();
		writeFile(`${root}${DCONF_PROFILE_FILE}`, profile);
		writeFile(`${root}${UPSTREAM_PROFILE_FILE}`, NEW_UPSTREAM);

		await refreshSettings(root);

		expect(readTextFile(`${root}${DCONF_PROFILE_FILE}`)).toBe(profile);
	});

	it('recognizes a profile from before checksums were recorded', async () => {
		const root = await applyBeforeUpdate();
		updateProfileChecksum(root, () => null);

		await refreshSettings(root);
		writeFile(`${root}${UPSTREAM_PROFILE_FILE}`, NEW_UPSTREAM);
		await refreshSettings(root);

		expect(readTextFile(`${root}${DCONF_PROFILE_FILE}`)).toBe(NEW_PROFILE);
	});

	it('keeps recorded settings that the installed GNOME version does not know', async () => {
		const root = await applyBeforeUpdate();
		const path = `${root}${APPLIED_STATE_FILE}`;
		writeFile(path, readTextFile(path).replace('accentColor', 'futureSetting'));
		writeFile(`${root}${UPSTREAM_PROFILE_FILE}`, NEW_UPSTREAM);

		await refreshSettings(root);

		expect(readTextFile(path)).toContain('futureSetting');
		expect(readTextFile(`${root}${DCONF_PROFILE_FILE}`)).toBe(NEW_PROFILE);
	});

	it('does nothing if no settings are applied', async () => {
		const root = useTempDir();
		writeFile(`${root}${UPSTREAM_PROFILE_FILE}`, OLD_UPSTREAM);

		await refreshSettings(root);

		expect(listDirectory(root)).toEqual(['usr']);
	});
});

describe('applyMonitors', () => {
	const MONITORS = '<monitors version="2"></monitors>\n';

	it('installs a monitor configuration that a reset removes', async () => {
		const root = useTempDir();
		const sourceFile = `${useTempDir()}/monitors.xml`;
		writeFile(sourceFile, MONITORS);

		await applyMonitors({ root, sourceFile });
		await applySettings({ root, settings: { accentColor: 'red' } });
		expect(readTextFile(`${root}${MONITORS_FILE}`)).toBe(MONITORS);

		await resetSettings(root);
		expect(pathExists(`${root}${MONITORS_FILE}`)).toBe(false);
		expect(pathExists(`${root}${APPLIED_STATE_FILE}`)).toBe(false);
	});

	it('does not remove a configuration installed by someone else', async () => {
		const root = useTempDir();
		const sourceFile = `${useTempDir()}/monitors.xml`;
		writeFile(sourceFile, MONITORS);
		await applyMonitors({ root, sourceFile });
		writeFile(`${root}${MONITORS_FILE}`, '<monitors version="2"><!-- other --></monitors>\n');

		await resetSettings(root);

		expect(pathExists(`${root}${MONITORS_FILE}`)).toBe(true);
	});

	it('rejects missing files and other contents', async () => {
		const root = useTempDir();
		const sourceFile = `${root}/monitors.xml`;

		await expect(applyMonitors({ root, sourceFile })).rejects.toThrowError('no monitor configuration found');
		writeFile(sourceFile, 'root:x:0:0\n');
		await expect(applyMonitors({ root, sourceFile })).rejects.toThrowError('is not a monitor configuration');
	});
});
