<script lang="ts">
	import { onMount } from 'svelte';
	import { base } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
	import { SITE } from '$lib/config/site';

	// A report needs one thing from the reader: what is wrong. The record it concerns arrives from
	// the panel the reader came from, and the place to check it is optional.
	let about = $state('');
	let at = $state('');
	let fromPanel = $state(false);
	let problem = $state('');
	let evidence = $state('');
	let copied = $state(false);
	let showText = $state(false);

	onMount(() => {
		const q = new URLSearchParams(location.search);
		about = q.get('about') ?? '';
		at = q.get('at') ?? '';
		fromPanel = !!about;
	});

	const recordLink = $derived(at ? `${SITE.url || location.origin + base}${at}` : '');
	const title = $derived(`Correction: ${about || problem.trim().slice(0, 60)}`.slice(0, 120));
	const text = $derived(
		[
			`Record: ${about || 'not named'}`,
			`Link: ${recordLink || 'none given'}`,
			'',
			'What is wrong or missing:',
			problem.trim(),
			'',
			'Where it can be checked:',
			evidence.trim() || 'not given'
		].join('\n')
	);
	/** GitHub fills an issue form from the address when each field's id is passed as a parameter. */
	const issueUrl = $derived(
		SITE.repo
			? `https://github.com/${SITE.repo}/issues/new?` +
					new URLSearchParams({
						template: 'correction.yml',
						title,
						record: about,
						link: recordLink,
						problem,
						evidence
					}).toString()
			: ''
	);

	async function copy() {
		showText = true;
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
			setTimeout(() => (copied = false), 2500);
		} catch {
			/* the text is on screen to copy by hand */
		}
	}
	function submit(e: SubmitEvent) {
		e.preventDefault();
		if (issueUrl) window.open(issueUrl, '_blank', 'noopener');
		else copy();
	}

	const field =
		'mt-1.5 w-full rounded-md border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:ring-1 focus:ring-accent';
	const NEXT = [
		'A person reads the report.',
		'The report is checked against a public record.',
		'If a record supports it, the map is changed and that record is listed on the Sources page.'
	];
</script>

<Seo
	title="Feedback"
	description="Report a wrong location, a closed site, a wrong figure, or a missing record. A person reads each report and checks it against a public record before the map changes."
/>

<div class="h-full overflow-y-auto">
	<div class="mx-auto max-w-2xl px-4 py-10 sm:py-14">
		<h1 class="text-2xl font-semibold sm:text-3xl">Feedback</h1>
		<p class="mt-3 leading-relaxed text-ink-muted">
			The map is built from public records. Readers cannot change it directly. To report a mistake,
			write what is wrong in the first box and press the button.
		</p>

		<form class="mt-8 space-y-5" onsubmit={submit}>
			{#if fromPanel}
				<p class="text-sm">
					<span class="text-ink-muted">This report is about</span>
					<span class="font-medium">{about}</span>
					{#if at}
						<a
							class="ml-1 text-xs text-ink-faint underline decoration-line underline-offset-2 hover:text-ink"
							href="{base}{at}">Back to it on the map</a
						>
					{/if}
				</p>
			{/if}
			<div>
				<label class="text-sm font-medium" for="fb-problem">What is wrong or missing</label>
				<textarea id="fb-problem" class={field} rows="5" required bind:value={problem}></textarea>
			</div>
			<div>
				<label class="text-sm font-medium" for="fb-evidence"
					>Where it can be checked <span class="font-normal text-ink-muted">(optional)</span></label
				>
				<input
					id="fb-evidence"
					class={field}
					bind:value={evidence}
					aria-describedby="fb-evidence-help"
					placeholder="A web address or the name of a public record"
				/>
				<p id="fb-evidence-help" class="mt-1.5 text-xs leading-relaxed text-ink-faint">
					A government record, a company filing, or a news report with a date. Feedback that names
					no source is still read.
				</p>
			</div>
			{#if !fromPanel}
				<div>
					<label class="text-sm font-medium" for="fb-about"
						>What the report is about <span class="font-normal text-ink-muted">(optional)</span
						></label
					>
					<input
						id="fb-about"
						class={field}
						bind:value={about}
						placeholder="A plant, a port, a county, a page, or a dataset"
					/>
				</div>
			{/if}

			<div class="border-t border-line pt-5">
				{#if SITE.repo}
					<button
						type="submit"
						class="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-canvas hover:brightness-110"
						>Send on GitHub</button
					>
					<p class="mt-3 text-xs leading-relaxed text-ink-faint">
						GitHub opens with the report filled in. Sending it needs a free GitHub account, and the
						report is public. Leave out private information.
					</p>
				{:else}
					<button
						type="submit"
						class="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-canvas hover:brightness-110"
						>{copied ? 'Report copied' : 'Copy the report'}</button
					>
					<p class="mt-3 text-xs leading-relaxed text-ink-faint">
						This site is not published yet, so reports are not being collected. The button copies
						the report so it can be sent once the site names where reports go.
					</p>
				{/if}
				<p class="sr-only" aria-live="polite">{copied ? 'Report copied' : ''}</p>
				{#if showText}
					<label class="mt-5 block text-sm font-medium" for="fb-text">Report text</label>
					<textarea id="fb-text" class="{field} font-mono text-xs" rows="9" readonly value={text}
					></textarea>
				{/if}
			</div>
		</form>

		<section class="mt-10 border-t border-line pt-6" aria-labelledby="fb-next">
			<h2 id="fb-next" class="text-sm font-semibold">After a report is sent</h2>
			<ol class="mt-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-ink-muted">
				{#each NEXT as step (step)}
					<li>{step}</li>
				{/each}
			</ol>
		</section>
	</div>
</div>
