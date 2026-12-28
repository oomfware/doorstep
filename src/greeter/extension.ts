import GLib from 'gi://GLib';

import { pathExists } from '../lib/fs.ts';
import type { Settings } from '../settings/settings.ts';

/** UUID of the shell extension that styles the login screen. */
export const EXTENSION_UUID = 'doorstep@oomfware.dev';

/** Path of the configuration read by the login screen extension. */
export const GREETER_CONFIG_FILE = '/etc/doorstep/greeter.json';

/** Path of the stylesheet loaded by the login screen extension. */
export const GREETER_STYLESHEET_FILE = '/etc/doorstep/greeter.css';

/** Values used for a custom background unless changed. */
export const STOCK_BACKGROUND = { fit: 'zoom', color: '#282828', blur: 0, dimming: 0 } as const;

// the shell's CSS parser has no support for hex colors with an alpha channel
const toCssColor = (hex: string): string => {
	const [red, green, blue, alpha = 255] = (hex.slice(1).match(/../g) ?? []).map((part) => parseInt(part, 16));
	return `rgba(${red}, ${green}, ${blue}, ${(alpha / 255).toFixed(3)})`;
};

/**
 * Render the background configuration for the login screen extension.
 *
 * @param settings settings to render
 * @returns JSON contents, or null if the stock background is kept
 */
export const renderGreeterConfig = (settings: Settings): string | null => {
	const {
		backgroundType = 'default',
		backgroundBlur = STOCK_BACKGROUND.blur,
		backgroundDimming = STOCK_BACKGROUND.dimming,
	} = settings;
	if (backgroundType === 'default') {
		return null;
	}
	const hasEffects = backgroundType === 'image';
	const background = {
		blur: hasEffects ? backgroundBlur : 0,
		brightness: hasEffects ? 1 - backgroundDimming / 100 : 1,
	};
	return `${JSON.stringify({ background }, null, '\t')}\n`;
};

/**
 * Render the stylesheet for the login screen extension.
 *
 * @param settings settings to render
 * @returns CSS contents, or null if there is nothing to restyle
 */
export const renderGreeterStylesheet = (settings: Settings): string | null => {
	const rules: string[] = [];
	if ((settings.backgroundType ?? 'default') !== 'default') {
		rules.push('.login-dialog { background: transparent; }');
	}
	if (settings.topBarBackgroundColor !== undefined) {
		rules.push(`#panel.login-screen { background-color: ${toCssColor(settings.topBarBackgroundColor)}; }`);
	}
	if (settings.topBarTextColor !== undefined) {
		const selectors = ['.panel-button', '.panel-button.clock-display .clock'];
		rules.push(
			`${selectors.map((selector) => `#panel.login-screen ${selector}`).join(', ')} { color: ${toCssColor(settings.topBarTextColor)}; }`,
		);
	}
	if (settings.enlargeWelcomeMessage === true) {
		rules.push('.login-dialog-banner { font-size: 1.5em; font-weight: bold; }');
	}
	return rules.length === 0 ? null : `${rules.join('\n')}\n`;
};

/**
 * Check whether the settings need the shell extension that styles the login screen.
 *
 * @param settings settings to inspect
 * @returns whether any setting is applied by the extension
 */
export const needsExtension = (settings: Settings): boolean =>
	renderGreeterConfig(settings) !== null || renderGreeterStylesheet(settings) !== null;

/**
 * Check whether the shell extension is installed on the live system.
 *
 * @returns whether it exists in a directory that the login screen loads extensions from
 */
export const isExtensionInstalled = (): boolean =>
	GLib.get_system_data_dirs().some((directory) =>
		pathExists(
			GLib.build_filenamev([directory, 'gnome-shell', 'extensions', EXTENSION_UUID, 'metadata.json']),
		),
	);
