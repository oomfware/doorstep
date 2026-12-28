import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';

import { listAccentColors } from '../settings/dconf-keys.ts';

const STYLE_RULES = [
	'.accent-button {',
	'  min-width: 24px;',
	'  min-height: 24px;',
	'  padding: 3px;',
	'  border-radius: 9999px;',
	'  background-color: var(--accent-bg-color);',
	'  background-clip: content-box;',
	'  box-shadow: none;',
	'}',
	'.accent-button:checked {',
	'  box-shadow: 0 0 0 3px var(--accent-bg-color);',
	'}',
	'.accent-button:focus-visible {',
	'  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent-bg-color) 30%, transparent);',
	'}',
	'.accent-button:checked:focus-visible {',
	'  box-shadow: 0 0 0 3px var(--accent-bg-color),',
	'    0 0 0 6px color-mix(in srgb, var(--accent-bg-color) 30%, transparent);',
	'}',
	'.style-preview-button {',
	'  padding: 3px;',
	'  border-radius: 12px;',
	'  min-width: 150px;',
	'  min-height: 100px;',
	'  background: none;',
	'  box-shadow: none;',
	'  outline: none;',
	'}',
	'.style-preview {',
	'  border-radius: 9px;',
	'  background: linear-gradient(135deg, #1f2129, #3b3e4b);',
	'}',
	'.style-preview.light {',
	'  background: linear-gradient(135deg, #b5c0cc, #e8ebef);',
	'}',
	'.style-preview-button:checked {',
	'  box-shadow: 0 0 0 3px var(--accent-bg-color);',
	'}',
	'.style-preview-button:focus-visible {',
	'  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent-bg-color) 30%, transparent);',
	'}',
	'.style-preview-button:checked:focus-visible {',
	'  box-shadow: 0 0 0 3px var(--accent-bg-color),',
	'    0 0 0 6px color-mix(in srgb, var(--accent-bg-color) 30%, transparent);',
	'}',
	'.style-preview-window {',
	'  margin: 20px 22px 18px 22px;',
	'  border-radius: 6px;',
	'  background: #36363a;',
	'  box-shadow: 0 1px 6px rgba(0, 0, 0, 0.45);',
	'}',
	'.style-preview.light .style-preview-window {',
	'  background: #fafafa;',
	'}',
	'.style-preview-header {',
	'  border-radius: 6px 6px 0 0;',
	'  background: #2b2b2e;',
	'}',
	'.style-preview.light .style-preview-header {',
	'  background: #e6e6e6;',
	'}',
];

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
	provider.load_from_string([...STYLE_RULES, ...createAccentRules()].join('\n'));
	Gtk.StyleContext.add_provider_for_display(display, provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
};
