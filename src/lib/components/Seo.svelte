<script lang="ts">
	import { page } from '$app/state';
	import { SITE } from '$lib/config/site';

	/** Page title and description for browsers, search engines, and link previews. */
	let { title = '', description = SITE.description }: { title?: string; description?: string } =
		$props();

	const full = $derived(title ? `${title} | ${SITE.name}` : `${SITE.name}: ${SITE.subject}`);
	// The published address is not set yet. Without it there is no canonical link to give.
	const canonical = $derived(SITE.url ? `${SITE.url}${page.url.pathname}` : '');
</script>

<svelte:head>
	<title>{full}</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content={SITE.name} />
	<meta property="og:title" content={full} />
	<meta property="og:description" content={description} />
	<meta name="twitter:card" content="summary" />
	{#if canonical}
		<link rel="canonical" href={canonical} />
		<meta property="og:url" content={canonical} />
	{/if}
</svelte:head>
