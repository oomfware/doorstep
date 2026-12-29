import GLib from 'gi://GLib';

import * as v from 'valibot';

import { IMAGE_IDS } from '../greeter/images.ts';
import { isMonitorConfiguration } from '../greeter/monitors.ts';
import { ChecksumSchema } from '../lib/checksum.ts';
import { validEntries } from '../lib/schemas.ts';
import { SettingsSchema } from '../settings/settings.ts';

const ImageDataSchema = v.object({
	/** SHA-256 checksum of the original image */
	sourceChecksum: ChecksumSchema,
	/** contents to install */
	data: v.pipe(
		v.string(),
		v.transform((data) => GLib.base64_decode(data)),
	),
});

const RequestImagesSchema = validEntries(v.entriesFromList(IMAGE_IDS, ImageDataSchema));

const RequestSchema = v.variant('type', [
	v.object({ type: v.literal('apply'), settings: SettingsSchema, images: RequestImagesSchema }),
	v.object({
		type: v.literal('install-monitors'),
		contents: v.pipe(v.string(), v.check(isMonitorConfiguration)),
	}),
	v.object({ type: v.literal('refresh') }),
	v.object({ type: v.literal('reset') }),
]);

/** Image contents to install. */
export type ImageData = v.InferOutput<typeof ImageDataSchema>;

/** Contents of the images to install; those left out are already in place or not used. */
export type RequestImages = v.InferOutput<typeof RequestImagesSchema>;

/** Change to the system configuration, performed as root. */
export type Request = v.InferOutput<typeof RequestSchema>;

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
	const result = v.safeParse(RequestSchema, JSON.parse(contents));
	if (!result.success) {
		throw new Error('malformed request');
	}
	return result.output;
};
