import Adw from 'gi://Adw';

import type { ClockFormat } from '../../settings/dconf-keys.ts';
import { SETTING_RANGES, type BackgroundFit, type BackgroundType } from '../../settings/settings.ts';
import { listCursorThemes, listIconThemes } from '../../system/themes.ts';
import type { PageContext } from '../context.ts';
import { resetButton, showWhen } from '../widgets/binding.ts';
import { labelChoices, toChoice } from '../widgets/choices.ts';
import { colorRow, comboRow, fontRow, imageRow, rowGroup, spinRow, switchRow } from '../widgets/rows.ts';
import { accentSelector, styleSelector } from '../widgets/selectors.ts';

const BACKGROUND_TYPES = labelChoices<BackgroundType>({
	default: 'Default',
	image: 'Image',
	color: 'Color',
});

const BACKGROUND_FITS = labelChoices<BackgroundFit>({
	zoom: 'Fill Each Screen',
	spanned: 'Span All Screens',
	wallpaper: 'Tile',
});

const CLOCK_FORMATS = labelChoices<ClockFormat>({
	'12h': '12-Hour',
	'24h': '24-Hour',
});

/**
 * Build the appearance settings page.
 *
 * @param context shared settings and window context
 * @returns the appearance page
 */
export const createAppearancePage = ({ store }: PageContext): Adw.PreferencesPage => {
	const page = new Adw.PreferencesPage({
		title: 'Appearance',
		iconName: 'applications-graphics-symbolic',
	});

	// #region style
	{
		const colorScheme = store.access('colorScheme');
		const styleGroup = rowGroup('Menu Style', [styleSelector(colorScheme)]);
		styleGroup.description = 'The rest of the login screen is always dark';
		styleGroup.headerSuffix = resetButton(colorScheme);
		page.add(styleGroup);

		const accentColor = store.access('accentColor');
		const accentGroup = rowGroup('Accent Color', [accentSelector(accentColor)]);
		accentGroup.headerSuffix = resetButton(accentColor);
		page.add(accentGroup);
	}
	// #endregion

	// #region background
	{
		const type = store.access('backgroundType');
		const imageRows = [
			imageRow({
				title: 'Image',
				subtitle: 'No image chosen',
				setting: store.access('backgroundImage'),
			}),
			comboRow({
				title: 'Fit',
				choices: BACKGROUND_FITS,
				setting: store.access('backgroundFit'),
			}),
			spinRow({
				title: 'Blur',
				subtitle: 'Radius in pixels',
				setting: store.access('backgroundBlur'),
				...SETTING_RANGES.backgroundBlur,
				step: 5,
				digits: 0,
			}),
			spinRow({
				title: 'Dimming',
				subtitle: 'Amount in percent',
				setting: store.access('backgroundDimming'),
				...SETTING_RANGES.backgroundDimming,
				step: 5,
				digits: 0,
			}),
		];
		const backgroundColorRow = colorRow({
			title: 'Color',
			setting: store.access('backgroundColor'),
			withAlpha: false,
		});
		showWhen(imageRows, type, (value) => value === 'image');
		showWhen([backgroundColorRow], type, (value) => value === 'color');
		page.add(
			rowGroup('Background', [
				comboRow({ title: 'Type', choices: BACKGROUND_TYPES, setting: type }),
				...imageRows,
				backgroundColorRow,
			]),
		);
	}
	// #endregion

	// #region top bar
	page.add(
		rowGroup('Top Bar', [
			colorRow({
				title: 'Background Color',
				setting: store.access('topBarBackgroundColor'),
				withAlpha: true,
			}),
			colorRow({ title: 'Text and Icon Color', setting: store.access('topBarTextColor'), withAlpha: true }),
			comboRow({
				title: 'Time Format',
				choices: CLOCK_FORMATS,
				setting: store.access('clockFormat'),
			}),
			switchRow({ title: 'Date', setting: store.access('clockShowDate') }),
			switchRow({ title: 'Weekday', setting: store.access('clockShowWeekday') }),
			switchRow({ title: 'Seconds', setting: store.access('clockShowSeconds') }),
			switchRow({ title: 'Battery Percentage', setting: store.access('showBatteryPercentage') }),
		]),
	);
	// #endregion

	// #region text, icons, and cursor
	page.add(
		rowGroup('Text, Icons, and Cursor', [
			fontRow({ title: 'Font', setting: store.access('font') }),
			spinRow({
				title: 'Text Scaling',
				subtitle: 'Multiplies the font size',
				setting: store.access('textScaling'),
				...SETTING_RANGES.textScaling,
				step: 0.05,
				digits: 2,
			}),
			comboRow({
				title: 'Icon Theme',
				choices: listIconThemes().map(toChoice),
				setting: store.access('iconTheme'),
			}),
			comboRow({
				title: 'Cursor Theme',
				choices: listCursorThemes().map(toChoice),
				setting: store.access('cursorTheme'),
			}),
			spinRow({
				title: 'Cursor Size',
				subtitle: 'Size in pixels',
				setting: store.access('cursorSize'),
				...SETTING_RANGES.cursorSize,
				step: 4,
				digits: 0,
			}),
		]),
	);
	// #endregion

	return page;
};
