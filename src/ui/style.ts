import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';

import { listAccentColors } from '../settings/dconf-keys.ts';

import styles from './style.css' with { type: 'css' };

// distributions that add accent colors also add matching variables to libadwaita
const createAccentRules = (): string[] =>
	listAccentColors().map((name) => `.accent-button.${name} { --accent-bg-color: var(--accent-${name}); }`);

/** Load the application's custom CSS into the default display. */
export const loadStyle = (): void => {
	const display = Gdk.Display.get_default();
	if (display === null) {
		return;
	}
	const provider = new Gtk.CssProvider();
	provider.load_from_string([styles, ...createAccentRules()].join('\n'));
	Gtk.StyleContext.add_provider_for_display(display, provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
};
