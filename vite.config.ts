import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// The published site lives in a folder (https://curtishoffmann.com/platbook/), so the build that
// publishes it sets BASE_PATH=/platbook. Local work leaves it unset and serves from the root.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
const base = (env?.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// 404.html is what GitHub Pages serves for an address that matches no page
			adapter: adapter({ fallback: '404.html' }),
			paths: { base }
		})
	]
});
