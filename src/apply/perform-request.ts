import { findCustomConf } from '../greeter/custom-conf.ts';
import {
	DCONF_SETTINGS_FILE,
	cleanUpDconfProfile,
	compileDatabase,
	installDconfProfile,
	refreshDconfProfile,
} from '../greeter/dconf-profile.ts';
import { EXTENSION_UUID, isExtensionInstalled, needsExtension } from '../greeter/extension.ts';
import { IMAGES, IMAGE_IDS, usesImage } from '../greeter/images.ts';
import { MONITORS_FILE } from '../greeter/monitors.ts';
import { computeChecksum } from '../lib/checksum.ts';
import { pathExists, pathInRoot, readFile, removeFile, writeFile } from '../lib/fs.ts';
import type { Settings } from '../settings/settings.ts';

import {
	readAppliedState,
	updateProfileChecksum,
	writeAppliedState,
	type AppliedState,
} from './applied-state.ts';
import { planAutomaticLogin } from './automatic-login.ts';
import { renderFiles, toAppliedSettings } from './plan.ts';
import type { Request, RequestImages } from './requests.ts';

/** Options for {@link performRequest}. */
export interface PerformRequestOptions {
	/** root directory to change, or `/` for the live system */
	root: string;
	/** change to make */
	request: Request;
}

const installSettings = (root: string, requested: Settings, images: RequestImages): void => {
	const previous = readAppliedState(root);
	const settings = toAppliedSettings(root, requested);
	const sourceChecksums: AppliedState['sourceChecksums'] = {};

	// check everything that can be checked before making the first change
	if (root === '/' && needsExtension(settings) && !isExtensionInstalled()) {
		throw new Error(`the '${EXTENSION_UUID}' shell extension is not installed`);
	}
	for (const image of IMAGE_IDS) {
		const path = pathInRoot(root, IMAGES[image].installedFile);
		if (usesImage(settings, image) && images[image] === undefined && !pathExists(path)) {
			throw new Error(`the ${image} image is missing`);
		}
	}
	const automaticLogin = planAutomaticLogin(root, settings.automaticLoginUser, previous);

	for (const image of IMAGE_IDS) {
		const path = pathInRoot(root, IMAGES[image].installedFile);
		const contents = images[image];
		if (!usesImage(settings, image)) {
			removeFile(path);
		} else if (contents === undefined) {
			sourceChecksums[image] = previous.sourceChecksums[image];
		} else {
			writeFile(path, contents.data);
			sourceChecksums[image] = contents.sourceChecksum;
		}
	}
	const files = renderFiles(settings);
	for (const [file, contents] of Object.entries(files)) {
		if (contents === null) {
			removeFile(pathInRoot(root, file));
		} else {
			writeFile(pathInRoot(root, file), contents);
		}
	}
	const updateProfile = files[DCONF_SETTINGS_FILE] === null ? cleanUpDconfProfile : installDconfProfile;
	const profileChecksum = updateProfile(root, previous.profileChecksum);
	// a reset relies on this record, so keep it even if compiling fails
	writeAppliedState(root, {
		settings,
		sourceChecksums,
		monitorsChecksum: previous.monitorsChecksum,
		profileChecksum,
		originalAutomaticLogin: automaticLogin.original,
	});
	if (automaticLogin.contents !== null) {
		writeFile(findCustomConf(root), automaticLogin.contents);
	}
	compileDatabase(root);
};

const installMonitors = (root: string, contents: string): void => {
	writeFile(pathInRoot(root, MONITORS_FILE), contents);
	writeAppliedState(root, { ...readAppliedState(root), monitorsChecksum: computeChecksum(contents) });
};

const removeMonitors = (root: string): void => {
	const state = readAppliedState(root);
	const path = pathInRoot(root, MONITORS_FILE);
	// leave the file alone if something else has replaced it
	if (
		state.monitorsChecksum !== null &&
		pathExists(path) &&
		computeChecksum(readFile(path)) === state.monitorsChecksum
	) {
		removeFile(path);
	}
	writeAppliedState(root, { ...state, monitorsChecksum: null });
};

const refresh = (root: string): void =>
	updateProfileChecksum(root, (checksum) => {
		// version 0.1.0 recorded no checksum, but neither do we when no profile is needed, as for monitors
		const needsProfile = checksum !== null || pathExists(pathInRoot(root, DCONF_SETTINGS_FILE));
		return needsProfile ? refreshDconfProfile(root, checksum) : null;
	});

/**
 * Change the system configuration. Requires write access to `root`.
 *
 * With any root other than `/`, only files below it are touched.
 *
 * @param options root directory and change to make
 * @throws {Error} if a required image, the shell extension, or GDM's dconf profile is missing, or the dconf
 *   database cannot be compiled
 * @throws {GLib.Error} if a file cannot be read or written, or `custom.conf` is malformed
 */
export const performRequest = ({ root, request }: PerformRequestOptions): void => {
	switch (request.type) {
		case 'apply': {
			installSettings(root, request.settings, request.images);
			break;
		}
		case 'install-monitors': {
			installMonitors(root, request.contents);
			break;
		}
		case 'refresh': {
			refresh(root);
			break;
		}
		case 'reset': {
			// compiling the dconf database comes last, since it fails if someone else's file is malformed
			removeMonitors(root);
			installSettings(root, {}, {});
			break;
		}
	}
};
