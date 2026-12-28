import Adw from 'gi://Adw';

import type { LogoType } from '../../settings/settings.ts';
import { listUsers } from '../../system/users.ts';
import type { PageContext } from '../context.ts';
import { showWhen } from '../widgets/binding.ts';
import { labelChoices, toChoice } from '../widgets/choices.ts';
import { comboRow, entryRow, imageRow, rowGroup, switchRow } from '../widgets/rows.ts';

const LOGO_TYPES = labelChoices<LogoType>({
	default: 'Default',
	image: 'Image',
	none: 'None',
});

/**
 * Build the login screen settings page.
 *
 * @param context shared settings and window context
 * @returns the login screen page
 */
export const createLoginScreenPage = ({ store }: PageContext): Adw.PreferencesPage => {
	const page = new Adw.PreferencesPage({ title: 'Login Screen', iconName: 'system-users-symbolic' });

	// #region logo
	{
		const type = store.access('logoType');
		const logoRow = imageRow({
			title: 'Image',
			subtitle: 'No image chosen',
			setting: store.access('logoImage'),
		});
		showWhen([logoRow], type, (value) => value === 'image');
		page.add(rowGroup('Logo', [comboRow({ title: 'Type', choices: LOGO_TYPES, setting: type }), logoRow]));
	}
	// #endregion

	// #region welcome message
	{
		const isShown = store.access('showWelcomeMessage');
		const messageRows = [
			entryRow({ title: 'Message', setting: store.access('welcomeMessage') }),
			switchRow({ title: 'Large Bold Text', setting: store.access('enlargeWelcomeMessage') }),
		];
		showWhen(messageRows, isShown, (value) => value);
		page.add(
			rowGroup('Welcome Message', [switchRow({ title: 'Show Message', setting: isShown }), ...messageRows]),
		);
	}
	// #endregion

	// #region login
	page.add(
		rowGroup('Login', [
			comboRow({
				title: 'Automatic Login',
				subtitle: 'Log in without a password when the computer starts',
				choices: [{ value: '', label: 'Off' }, ...listUsers().map(toChoice)],
				setting: store.access('automaticLoginUser'),
			}),
			switchRow({
				title: 'Fingerprint Login',
				subtitle: 'For users with a fingerprint set up in Settings',
				setting: store.access('enableFingerprint'),
			}),
			switchRow({
				title: 'Hide User List',
				subtitle: 'Ask for a username instead',
				setting: store.access('disableUserList'),
			}),
			switchRow({
				title: 'Hide Power Menu',
				subtitle: 'Remove Suspend, Restart, and Power Off from the top bar',
				setting: store.access('disableRestartButtons'),
			}),
		]),
	);
	// #endregion

	return page;
};
