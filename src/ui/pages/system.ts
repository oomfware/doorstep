import Adw from 'gi://Adw';

import { applyMonitors, defaultMonitorsPath } from '../../apply/apply.ts';
import { applyKeyboardLayouts } from '../../system/keyboard.ts';
import type { PageContext } from '../context.ts';
import { actionRow, rowGroup } from '../widgets/rows.ts';

/**
 * Build the page for copying system-wide configuration from the current session.
 *
 * @param context shared settings and window context
 * @returns the system page
 */
export const createSystemPage = ({ toast, runBusy }: PageContext): Adw.PreferencesPage => {
	const page = new Adw.PreferencesPage({ title: 'System', iconName: 'emblem-system-symbolic' });

	const group = rowGroup('Copy from Current Session', [
		actionRow({
			title: 'Displays',
			subtitle: 'Arrangement, resolution, and scale',
			buttonLabel: 'Copy',
			onActivate: () =>
				runBusy(async () => {
					await applyMonitors({ root: '/', sourceFile: defaultMonitorsPath() });
					toast('Display settings copied to the login screen');
				}),
		}),
		actionRow({
			title: 'Keyboard Layouts',
			subtitle: 'Up to four layouts, without input methods',
			buttonLabel: 'Copy',
			onActivate: () =>
				runBusy(async () => {
					await applyKeyboardLayouts();
					toast('Keyboard layouts copied');
				}),
		}),
	]);
	group.description =
		'Copied immediately, without Apply, and also used as the default for new users. Resetting the login screen does not undo keyboard layouts.';
	page.add(group);

	return page;
};
