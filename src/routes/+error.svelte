<script lang="ts">
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import Mark from '$lib/components/Mark.svelte';

	const missing = $derived(page.status === 404);
	const LINK = 'underline decoration-line underline-offset-4 hover:text-accent';
</script>

<svelte:head>
	<title>{missing ? 'Page not found' : 'Page error'}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="h-full overflow-y-auto">
	<div class="mx-auto max-w-3xl px-4 py-16">
		<Mark size={28} />
		<h1 class="mt-5 text-2xl font-semibold sm:text-3xl">
			{missing ? 'No page at this address' : 'This page could not be shown'}
		</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">
			{missing
				? 'The address may be mistyped, or the page may have moved.'
				: 'Reloading the page may help.'}
		</p>
		<ul class="mt-6 space-y-2">
			<li><a class={LINK} href="{base}/">The map</a></li>
			<li><a class={LINK} href="{base}/county/">County profiles</a></li>
			<li><a class={LINK} href="{base}/trace/">Trace a commodity</a></li>
			<li><a class={LINK} href="{base}/learn/">Learn</a></li>
			<li><a class={LINK} href="{base}/sources/">Sources</a></li>
		</ul>
	</div>
</div>
