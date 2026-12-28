import { readStockDconfSettings } from '../greeter/dconf.ts';
import { STOCK_BACKGROUND } from '../greeter/extension.ts';
import type { CompleteSettings, CustomSettings } from '../settings/settings.ts';

import { readStockAutomaticLoginUser } from './automatic-login.ts';

const STOCK_CUSTOM_SETTINGS: Omit<CustomSettings, 'automaticLoginUser'> = {
	backgroundType: 'default',
	backgroundImage: '',
	backgroundFit: STOCK_BACKGROUND.fit,
	backgroundColor: STOCK_BACKGROUND.color,
	backgroundBlur: STOCK_BACKGROUND.blur,
	backgroundDimming: STOCK_BACKGROUND.dimming,
	topBarTextColor: '#ffffff',
	topBarBackgroundColor: '#00000000',
	enlargeWelcomeMessage: false,
	logoType: 'default',
	logoImage: '',
};

/**
 * Read the values the login screen uses when Doorstep changes nothing.
 *
 * They include changes made by the distribution or the administrator.
 *
 * @param root root directory, or `/` for the live system
 * @returns a stock value for every setting
 */
export const readStockSettings = (root: string): CompleteSettings => ({
	...readStockDconfSettings(root),
	...STOCK_CUSTOM_SETTINGS,
	automaticLoginUser: readStockAutomaticLoginUser(root),
});
