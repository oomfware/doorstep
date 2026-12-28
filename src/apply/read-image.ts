import GdkPixbuf from 'gi://GdkPixbuf';

import { computeChecksum } from '../lib/checksum.ts';
import { pathExists, readFile } from '../lib/fs.ts';

import type { ImageData } from './requests.ts';

// larger images noticeably delay the login screen, or break it outright
const MAX_BYTES = 16 * 1024 * 1024;
const MAX_PIXELS = 50_000_000;
const MAX_SIDE = 16384;

/** Dimensions of an image in pixels. */
export interface ImageSize {
	/** width in pixels */
	width: number;
	/** height in pixels */
	height: number;
}

/**
 * Compute the largest size that is safe to show on the login screen, preserving the aspect ratio.
 *
 * @param size original dimensions
 * @returns reduced dimensions, or the original ones if they are small enough
 */
export const fitImageSize = ({ width, height }: ImageSize): ImageSize => {
	const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (width * height)), MAX_SIDE / width, MAX_SIDE / height);
	return {
		width: Math.max(1, Math.floor(width * scale)),
		height: Math.max(1, Math.floor(height * scale)),
	};
};

const shrinkImage = (path: string, { width, height }: ImageSize): Uint8Array => {
	// the orientation tag that cameras write is lost when saving
	const pixbuf = GdkPixbuf.Pixbuf.new_from_file_at_scale(
		path,
		width,
		height,
		true,
	)?.apply_embedded_orientation();
	if (!pixbuf) {
		throw new Error(`failed to read image '${path}'`);
	}
	const [ok, data] = pixbuf.hasAlpha
		? pixbuf.save_to_bufferv('png', [], [])
		: pixbuf.save_to_bufferv('jpeg', ['quality'], ['92']);
	if (!ok) {
		throw new Error(`failed to shrink image '${path}'`);
	}
	return data;
};

/**
 * Read an image to be installed for the login screen, shrinking it if it is very large.
 *
 * @param path absolute path of the image
 * @returns contents to install and the checksum of the original
 * @throws {Error} if the file does not exist or cannot be read as an image
 * @throws {GLib.Error} if the image cannot be read
 */
export const readImage = (path: string): ImageData => {
	if (!pathExists(path)) {
		throw new Error(`image '${path}' does not exist`);
	}
	const [format, width, height] = GdkPixbuf.Pixbuf.get_file_info(path);
	if (format === null) {
		throw new Error(`'${path}' cannot be read as an image`);
	}
	const original = readFile(path);
	const size = fitImageSize({ width, height });
	const isSafe = original.length <= MAX_BYTES && size.width === width && size.height === height;
	return {
		sourceChecksum: computeChecksum(original),
		data: isSafe ? original : shrinkImage(path, size),
	};
};
