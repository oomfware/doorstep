import Adw from 'gi://Adw';

import type { AccelProfile, PowerButtonAction, SendEvents } from '../../settings/dconf-keys.ts';
import { SETTING_RANGES } from '../../settings/settings.ts';
import type { PageContext } from '../context.ts';
import { labelChoices } from '../widgets/choices.ts';
import { comboRow, rowGroup, spinRow, switchRow } from '../widgets/rows.ts';

const ACCEL_PROFILES = labelChoices<AccelProfile>({
	default: 'Device Default',
	adaptive: 'On',
	flat: 'Off',
});

const SEND_EVENTS = labelChoices<SendEvents>({
	enabled: 'On',
	'disabled-on-external-mouse': 'Off While a Mouse Is Connected',
	disabled: 'Off',
});

const POWER_BUTTON_ACTIONS = labelChoices<PowerButtonAction>({
	nothing: 'Nothing',
	suspend: 'Suspend',
	hibernate: 'Hibernate',
	interactive: 'Power Off',
});

const formatDelay = (seconds: number): string => {
	if (seconds === 0) {
		return 'Never';
	}
	const minutes = Math.round((seconds / 60) * 10) / 10;
	return minutes === 1 ? '1 Minute' : `${minutes} Minutes`;
};

const createDelayChoices = (minutes: readonly number[]) =>
	minutes.map((value) => ({ value: value * 60, label: formatDelay(value * 60) }));

const BLANK_DELAYS = createDelayChoices([1, 2, 3, 4, 5, 8, 10, 15, 30, 0]);
const SUSPEND_DELAYS = createDelayChoices([5, 10, 15, 20, 30, 45, 60, 90, 120, 0]);

/**
 * Build the settings page covering input devices and power.
 *
 * @param context shared settings and window context
 * @returns the devices page
 */
export const createDevicesPage = ({ store }: PageContext): Adw.PreferencesPage => {
	const page = new Adw.PreferencesPage({ title: 'Devices and Power', iconName: 'input-mouse-symbolic' });

	page.add(
		rowGroup('Mouse', [
			spinRow({
				title: 'Pointer Speed',
				setting: store.access('mouseSpeed'),
				...SETTING_RANGES.mouseSpeed,
				step: 0.05,
				digits: 2,
			}),
			comboRow({
				title: 'Pointer Acceleration',
				subtitle: 'Faster movements move the pointer farther',
				choices: ACCEL_PROFILES,
				setting: store.access('mouseAcceleration'),
			}),
			switchRow({
				title: 'Natural Scrolling',
				subtitle: 'Scrolling moves the content, not the view',
				setting: store.access('mouseNaturalScroll'),
			}),
		]),
	);

	page.add(
		rowGroup('Touchpad', [
			comboRow({
				title: 'Touchpad',
				choices: SEND_EVENTS,
				setting: store.access('touchpadSendEvents'),
			}),
			spinRow({
				title: 'Pointer Speed',
				setting: store.access('touchpadSpeed'),
				...SETTING_RANGES.touchpadSpeed,
				step: 0.05,
				digits: 2,
			}),
			switchRow({ title: 'Tap to Click', setting: store.access('touchpadTapToClick') }),
			switchRow({
				title: 'Natural Scrolling',
				subtitle: 'Scrolling moves the content, not the view',
				setting: store.access('touchpadNaturalScroll'),
			}),
		]),
	);

	page.add(
		rowGroup('Power', [
			comboRow({
				title: 'Power Button Behavior',
				choices: POWER_BUTTON_ACTIONS,
				setting: store.access('powerButtonAction'),
			}),
		]),
	);

	page.add(
		rowGroup('When Inactive', [
			comboRow({
				title: 'Turn Off Screen',
				choices: BLANK_DELAYS,
				formatValue: formatDelay,
				setting: store.access('screenBlankDelay'),
			}),
			comboRow({
				title: 'Suspend When Plugged In',
				choices: SUSPEND_DELAYS,
				formatValue: formatDelay,
				setting: store.access('acSuspendDelay'),
			}),
			comboRow({
				title: 'Suspend on Battery',
				choices: SUSPEND_DELAYS,
				formatValue: formatDelay,
				setting: store.access('batterySuspendDelay'),
			}),
		]),
	);

	return page;
};
