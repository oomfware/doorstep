import GLib from 'gi://GLib';

import { IMAGE_IDS, type ImageId } from '../greeter/images.ts';
import { isMonitorConfiguration } from '../greeter/monitors.ts';
import { isChecksum } from '../lib/checksum.ts';
import { isRecord } from '../lib/json.ts';
import { parseSettings, type Settings } from '../settings/settings.ts';

/** Image contents to install. */
export interface ImageData {
	/** SHA-256 checksum of the original image */
	sourceChecksum: string;
	/** contents to install */
	data: Uint8Array;
}

/** Contents of the images to install; those left out are already in place or not used. */
export type RequestImages = Partial<Record<ImageId, ImageData>>;

/** Change to the system configuration, performed as root. */
export type Request =
	| { type: 'apply'; settings: Settings; images: RequestImages }
	| { type: 'install-monitors'; contents: string }
	| { type: 'refresh' }
	| { type: 'reset' };

/**
 * Serialize a request for the privileged helper.
 *
 * @param request request to serialize
 * @returns JSON with binary data encoded as base64
 */
export const serializeRequest = (request: Request): string =>
	JSON.stringify(request, (_key, value: unknown) =>
		value instanceof Uint8Array ? GLib.base64_encode(value) : value,
	);

/**
 * Parse a request received by the privileged helper.
 *
 * @param contents JSON produced by {@link serializeRequest}; not trusted
 * @returns request containing only valid settings
 * @throws {Error} if the request is malformed
 */
export const parseRequest = (contents: string): Request => {
	const parsed: unknown = JSON.parse(contents);
	if (!isRecord(parsed)) {
		throw new Error('malformed request');
	}
	switch (parsed.type) {
		case 'apply': {
			const images: RequestImages = {};
			for (const image of IMAGE_IDS) {
				const entry = isRecord(parsed.images) ? parsed.images[image] : undefined;
				if (isRecord(entry) && typeof entry.data === 'string' && isChecksum(entry.sourceChecksum)) {
					images[image] = { sourceChecksum: entry.sourceChecksum, data: GLib.base64_decode(entry.data) };
				}
			}
			return { type: 'apply', settings: parseSettings(parsed.settings), images };
		}
		case 'install-monitors': {
			if (typeof parsed.contents !== 'string' || !isMonitorConfiguration(parsed.contents)) {
				throw new Error('malformed request');
			}
			return { type: 'install-monitors', contents: parsed.contents };
		}
		case 'refresh': {
			return { type: 'refresh' };
		}
		case 'reset': {
			return { type: 'reset' };
		}
		default: {
			throw new Error('unknown request');
		}
	}
};
