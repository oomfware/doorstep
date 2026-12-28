import GdkPixbuf from 'gi://GdkPixbuf';

import { describe, expect, it } from 'vitest';

import { readFile, writeFile } from '../lib/fs.ts';
import { useTempDir } from '../test-utils.ts';

import { fitImageSize, readImage } from './read-image.ts';

const createImage = (path: string, width: number, height: number): void => {
	const pixbuf = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, false, 8, width, height);
	pixbuf?.fill(0x336699ff);
	pixbuf?.savev(path, 'png', [], []);
};

describe('fitImageSize', () => {
	it('keeps common sizes, including three 4K monitors side by side', () => {
		expect(fitImageSize({ width: 11520, height: 2160 })).toEqual({ width: 11520, height: 2160 });
	});

	it('limits the pixel count and the longest side', () => {
		const large = fitImageSize({ width: 20000, height: 10000 });
		expect(large).toEqual({ width: 10000, height: 5000 });
		expect(fitImageSize({ width: 100, height: 40000 })).toEqual({ width: 40, height: 16384 });
	});
});

describe('readImage', () => {
	it('keeps normal images as they are', () => {
		const path = `${useTempDir()}/image.png`;
		createImage(path, 64, 32);

		expect(readImage(path).data).toEqual(readFile(path));
	});

	it('shrinks images that are too large', () => {
		const directory = useTempDir();
		createImage(`${directory}/image.png`, 20000, 20);

		const { data } = readImage(`${directory}/image.png`);
		writeFile(`${directory}/shrunk`, data);

		const [format, width] = GdkPixbuf.Pixbuf.get_file_info(`${directory}/shrunk`);
		expect(format).not.toBeNull();
		// the exact width depends on rounding the height
		expect(width).toBeGreaterThan(15000);
		expect(width).toBeLessThanOrEqual(16384);
	});

	it('keeps the orientation of photos it shrinks', () => {
		const directory = useTempDir();
		const pixbuf = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, false, 8, 20000, 20);
		pixbuf?.fill(0x336699ff);
		pixbuf?.savev(`${directory}/plain.jpg`, 'jpeg', [], []);
		const plain = readFile(`${directory}/plain.jpg`);
		// EXIF segment with a single tag: orientation (0x0112) = 6, rotated by 90 degrees
		const tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
		const exif = [0xff, 0xe1, 0, tiff.length + 8, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
		writeFile(`${directory}/photo.jpg`, Uint8Array.from([...plain.slice(0, 2), ...exif, ...plain.slice(2)]));

		writeFile(`${directory}/shrunk`, readImage(`${directory}/photo.jpg`).data);

		const [, width, height] = GdkPixbuf.Pixbuf.get_file_info(`${directory}/shrunk`);
		expect(height).toBeGreaterThan(width);
	});

	it('rejects missing files and files that are not images', () => {
		const path = `${useTempDir()}/image.png`;

		expect(() => readImage(path)).toThrowError('does not exist');
		writeFile(path, 'not an image');
		expect(() => readImage(path)).toThrowError('cannot be read as an image');
	});
});
