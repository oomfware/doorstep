import { defineConfig } from 'rolldown';

export default defineConfig({
	input: { main: 'src/main.ts', helper: 'src/helper.ts' },
	platform: 'neutral',
	external: [/^gi:\/\//, /^resource:\/\//, 'system'],
	output: {
		dir: 'dist',
		format: 'esm',
		comments: false,
		cleanDir: true,
		chunkFileNames: '[name].js',
		// pkexec starts the helper directly
		banner: (chunk) => (chunk.name === 'helper' ? '#!/usr/bin/gjs -m' : ''),
	},
});
