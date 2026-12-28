import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import { listAccentColors, type ColorScheme } from '../../settings/dconf-keys.ts';
import type { Accessor } from '../../settings/settings-store.ts';

import { bind } from './binding.ts';
import { labelChoices } from './choices.ts';

const STYLES = labelChoices<ColorScheme>({ default: 'Dark', 'prefer-light': 'Light' });

const bindToggles = <T>(setting: Accessor<T>, buttons: ReadonlyMap<T, Gtk.ToggleButton>): void => {
	const [firstButton, ...otherButtons] = buttons.values();
	for (const button of otherButtons) {
		button.set_group(firstButton);
	}
	const change = bind(setting, (value) => buttons.get(value)?.set_active(true));
	for (const [value, button] of buttons) {
		button.connect('toggled', () => {
			if (button.active) {
				change(value);
			}
		});
	}
};

const selectorRow = (child: Gtk.Widget): Adw.PreferencesRow =>
	new Adw.PreferencesRow({ child, activatable: false, focusable: false });

/**
 * Create a row with centered accent color buttons, matching GNOME Settings.
 *
 * @param setting accent color setting
 * @returns the preference row containing the buttons
 */
export const accentSelector = (setting: Accessor<string>): Adw.PreferencesRow => {
	const box = new Gtk.Box({
		spacing: 12,
		marginTop: 12,
		marginBottom: 12,
		halign: Gtk.Align.CENTER,
	});
	const buttons = new Map<string, Gtk.ToggleButton>();
	for (const value of listAccentColors()) {
		const button = new Gtk.ToggleButton({
			tooltipText: `${value.charAt(0).toUpperCase()}${value.slice(1)}`,
			cssClasses: ['accent-button', value],
		});
		buttons.set(value, button);
		box.append(button);
	}
	bindToggles(setting, buttons);
	return selectorRow(box);
};

const createStyleButton = (colorScheme: ColorScheme): Gtk.ToggleButton => {
	const preview = new Gtk.Box({
		orientation: Gtk.Orientation.VERTICAL,
		overflow: Gtk.Overflow.HIDDEN,
		hexpand: true,
		cssClasses: ['style-preview-window'],
	});
	preview.append(new Gtk.Box({ cssClasses: ['style-preview-header'], heightRequest: 12 }));
	preview.append(new Gtk.Box({ heightRequest: 40 }));
	const card = new Gtk.Box({
		overflow: Gtk.Overflow.HIDDEN,
		cssClasses: colorScheme === 'prefer-light' ? ['style-preview', 'light'] : ['style-preview'],
	});
	card.append(preview);
	return new Gtk.ToggleButton({
		child: card,
		halign: Gtk.Align.CENTER,
		cssClasses: ['style-preview-button'],
	});
};

/**
 * Create a row with two preview cards for choosing light or dark menus, matching GNOME Settings.
 *
 * @param setting color scheme setting
 * @returns the preference row containing the cards
 */
export const styleSelector = (setting: Accessor<ColorScheme>): Adw.PreferencesRow => {
	const box = new Gtk.Box({
		homogeneous: true,
		spacing: 24,
		marginTop: 18,
		marginBottom: 12,
		marginStart: 12,
		marginEnd: 12,
		halign: Gtk.Align.CENTER,
	});
	const buttons = new Map<ColorScheme, Gtk.ToggleButton>();
	for (const { value, label } of STYLES) {
		const button = createStyleButton(value);
		buttons.set(value, button);
		const column = new Gtk.Box({
			orientation: Gtk.Orientation.VERTICAL,
			spacing: 8,
			halign: Gtk.Align.CENTER,
		});
		column.append(button);
		column.append(new Gtk.Label({ label }));
		button.update_property([Gtk.AccessibleProperty.LABEL], [label]);
		box.append(column);
	}
	bindToggles(setting, buttons);
	return selectorRow(box);
};
