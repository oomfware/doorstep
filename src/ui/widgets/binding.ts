import Gtk from 'gi://Gtk';

import type { Accessor } from '../../settings/settings-store.ts';

/**
 * Keep a widget in sync with a setting.
 *
 * Widgets may adjust values they are given, e.g. by clamping or reformatting them. Changes reported while a
 * value is being shown are ignored, so that this does not change the setting.
 *
 * @param setting setting to show
 * @param show function that shows a value in the widget
 * @returns function to call with every change reported by the widget
 */
export const bind = <T>(setting: Accessor<T>, show: (value: T) => void): ((value: T) => void) => {
	let isShowing = false;
	const sync = (): void => {
		isShowing = true;
		show(setting.get());
		isShowing = false;
	};
	setting.subscribe(sync);
	sync();
	return (value) => {
		if (!isShowing) {
			setting.set(value);
		}
	};
};

/**
 * Show widgets only while a setting has a suitable value.
 *
 * @param widgets widgets to show or hide
 * @param setting setting that decides
 * @param isSuitable check whether the widgets should be visible for a value
 */
export const showWhen = <T>(
	widgets: readonly Gtk.Widget[],
	setting: Accessor<T>,
	isSuitable: (value: T) => boolean,
): void => {
	bind(setting, (value) => {
		for (const widget of widgets) {
			widget.visible = isSuitable(value);
		}
	});
};

/**
 * Create a button that resets a setting, visible only while the setting is changed.
 *
 * @param setting setting to reset
 * @returns the button
 */
export const resetButton = (
	setting: Pick<Accessor<unknown>, 'isChanged' | 'reset' | 'subscribe'>,
): Gtk.Button => {
	const button = new Gtk.Button({
		iconName: 'edit-undo-symbolic',
		tooltipText: 'Reset to Default',
		valign: Gtk.Align.CENTER,
		cssClasses: ['flat'],
	});
	const sync = (): void => {
		button.visible = setting.isChanged();
	};
	button.connect('clicked', () => setting.reset());
	setting.subscribe(sync);
	sync();
	return button;
};
