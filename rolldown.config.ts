import { transform } from 'lightningcss';
import { defineConfig, type Plugin } from 'rolldown';

const css = (): Plugin => ({
	name: 'css',
	async load(_id, { rawId, attributes }) {
		if (attributes.type !== 'css') {
			return null;
		}
		const { code, warnings } = transform({
			filename: rawId,
			code: await this.fs.readFile(rawId),
			// GTK warns about blocks without a trailing semicolon, which minifying removes
			minify: false,
		});
		for (const { message, loc } of warnings) {
			this.warn(`${rawId}:${loc.line}:${loc.column}: ${message}`);
		}

		return { code: code.toString(), moduleType: 'text' };
	},
});

export default defineConfig({
	input: { main: 'src/main.ts', helper: 'src/helper.ts' },
	platform: 'neutral',
	external: [/^gi:\/\//, /^resource:\/\//, 'system'],
	experimental: { importAttributes: true },
	plugins: [css()],
	output: {
		dir: 'dist',
		format: 'esm',
		comments: false,
		cleanDir: true,
	},
});
