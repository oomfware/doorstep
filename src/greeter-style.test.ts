import { describe, expect, it } from 'vitest';

import { renderGreeterConfig, renderGreeterStylesheet } from './greeter-style.ts';

describe('renderGreeterConfig', () => {
	it('is not needed for the stock background', () => {
		expect(renderGreeterConfig({ backgroundBlur: 20 })).toBeNull();
	});

	it('converts dimming to brightness', () => {
		const config = renderGreeterConfig({
			backgroundType: 'image',
			backgroundBlur: 20,
			backgroundDimming: 25,
		});

		expect(JSON.parse(config ?? '')).toEqual({ background: { blur: 20, brightness: 0.75 } });
	});

	it('ignores image effects for solid colors', () => {
		const config = renderGreeterConfig({
			backgroundType: 'color',
			backgroundBlur: 20,
			backgroundDimming: 25,
		});

		expect(JSON.parse(config ?? '')).toEqual({ background: { blur: 0, brightness: 1 } });
	});
});

describe('renderGreeterStylesheet', () => {
	it('is not needed for unchanged settings', () => {
		expect(renderGreeterStylesheet({ enlargeWelcomeMessage: false })).toBeNull();
	});

	it('writes colors the shell can parse', () => {
		const css = renderGreeterStylesheet({ topBarBackgroundColor: '#11223380', topBarTextColor: '#ffffff' });

		expect(css).toContain('#panel.login-screen { background-color: rgba(17, 34, 51, 0.502); }');
		expect(css).toContain('color: rgba(255, 255, 255, 1.000);');
	});
});
