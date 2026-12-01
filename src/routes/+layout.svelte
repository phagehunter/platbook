<script lang="ts">
	import './layout.css';
	import 'maplibre-gl/dist/maplibre-gl.css';
	// Public Sans, served from this site's own files
	import '@fontsource-variable/public-sans/wght.css';
	import publicSans from '@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2?url';
	import favicon from '$lib/assets/favicon.svg';
	import { base } from '$app/paths';
	import { navigating, page } from '$app/state';
	import { busy } from '$lib/data/busy.svelte';
	import Mark from '$lib/components/Mark.svelte';
	import { SITE } from '$lib/config/site';

	let { children } = $props();

	const NAV = [
		['', 'Map'],
		['trace/', 'Trace'],
		['learn/', 'Learn'],
		['sources/', 'Sources'],
		['feedback/', 'Feedback']
	];
	/** The section a page belongs to: "learn/consolidation/" sits under "learn/". */
	const here = (path: string) => {
		const at = page.url.pathname.slice(base.length + 1);
		return path === '' ? at === '' : at.startsWith(path);
	};
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="preload" as="font" type="font/woff2" href={publicSans} crossorigin="anonymous" />
	<meta name="theme-color" content="#0b0f14" />
</svelte:head>

<div class="flex h-dvh flex-col">
	<a
		href="#content"
		class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm"
		>Skip to content</a
	>
	<header
		class="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4"
	>
		<a
			href="{base}/"
			data-sveltekit-reload
			class="flex h-12 shrink-0 items-center gap-2 text-sm font-semibold"
		>
			<Mark busy={busy.n > 0 || !!navigating.to} />
			<span class="max-[26rem]:sr-only">{SITE.name}</span>
		</a>
		<nav aria-label="Site" class="flex items-center gap-4 text-sm text-ink-muted sm:gap-5">
			{#each NAV as [path, label] (path)}
				<a
					href="{base}/{path}"
					class="flex h-12 items-center hover:text-ink {here(path)
						? 'text-ink shadow-[inset_0_-2px_0_var(--color-accent)]'
						: ''}"
					aria-current={here(path) ? 'page' : undefined}>{label}</a
				>
			{/each}
		</nav>
	</header>
	<main id="content" tabindex="-1" class="relative min-h-0 flex-1 focus:outline-none">
		{@render children()}
	</main>
</div>
