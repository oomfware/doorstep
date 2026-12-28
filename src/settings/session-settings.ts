import Gio from 'gi://Gio';

import {
	DCONF_KEYS,
	LOGIN_SCREEN_SCHEMA,
	isDconfKeyId,
	isValidDconfValue,
	lookupSchemaKey,
	readDconfSettings,
} from './dconf-keys.ts';
import type { Settings } from './settings.ts';

/**
 * Read the current user's desktop settings.
 *
 * @returns values from the current session, except for those that only exist on the login screen
 */
export const readSessionSettings = (): Settings => {
	const settings = readDconfSettings((definition) =>
		lookupSchemaKey(definition) === null
			? undefined
			: new Gio.Settings({ schemaId: definition.schema }).get_value(definition.key).deepUnpack(),
	);
	return Object.fromEntries(
		Object.entries(settings).filter(
			([id, value]) =>
				isValidDconfValue(id, value) && !(isDconfKeyId(id) && DCONF_KEYS[id].schema === LOGIN_SCREEN_SCHEMA),
		),
	);
};
