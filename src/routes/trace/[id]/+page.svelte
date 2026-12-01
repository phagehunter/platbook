<script lang="ts">
	import Key from '$lib/components/Key.svelte';
	import { base } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
	import { SOURCE_BY_ID } from '$lib/config/sources';
	import { STAGE_BY_ID } from '$lib/config/stages';

	let { data } = $props();
	const t = $derived(data.trace);
</script>

<Seo title="{t.name}: a trace" description={t.summary} />

<div class="h-full overflow-y-auto">
	<article class="mx-auto max-w-3xl px-4 py-10 sm:py-14">
		<p class="text-sm text-ink-muted">
			<a class="underline decoration-line underline-offset-4 hover:text-ink" href="{base}/trace/"
				>Trace a commodity</a
			>
		</p>
		<h1 class="mt-2 text-2xl font-semibold sm:text-3xl">{t.name}</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">{t.intro}</p>
		<p class="mt-5">
			<a
				class="inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-canvas hover:brightness-110"
				href="{base}/?walk={t.id}">Follow these steps on the map</a
			>
		</p>

		<ol class="mt-10 space-y-12">
			{#each t.steps as s, i (i)}
				{@const stage = STAGE_BY_ID[s.stage]}
				<li>
					<h2 class="flex items-start gap-3 text-xl font-semibold">
						<Key color={stage.color} n={i + 1} class="mt-0.5" />
						<span class="min-w-0">
							<span class="sr-only">Step {i + 1}:</span>
							{s.title}
							<span class="ml-1.5 text-xs font-normal whitespace-nowrap text-ink-muted"
								>{stage.name}</span
							>
						</span>
					</h2>
					{#each s.text as para (para)}
						<p class="mt-3 max-w-2xl leading-relaxed">{para}</p>
					{/each}

					{#if s.tables?.length}
						<div class="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
							{#each s.tables as tb (tb.title)}
								<table class="w-full text-sm">
									<caption class="pb-1.5 text-left text-xs text-ink-muted">{tb.title}</caption>
									<tbody>
										{#each tb.rows as [name, value] (name)}
											<tr class="border-t border-line">
												<th scope="row" class="py-1.5 pr-3 text-left font-normal">{name}</th>
												<td class="py-1.5 text-right whitespace-nowrap text-ink-muted tabular-nums"
													>{value}</td
												>
											</tr>
										{/each}
									</tbody>
								</table>
							{/each}
						</div>
					{/if}

					{#if s.map}
						<p class="mt-5">
							<a
								class="inline-flex items-center gap-2 rounded-md border border-line px-3.5 py-2 text-sm hover:border-ink-faint hover:bg-surface"
								href="{base}/{s.map.href}"
								data-sveltekit-reload
							>
								{s.map.label}
							</a>
						</p>
					{/if}
					{#if s.limit}
						<p class="mt-4 max-w-2xl text-sm leading-relaxed text-ink-muted">{s.limit}</p>
					{/if}
					<p class="mt-3 text-xs leading-relaxed text-ink-faint">
						Source:
						{#each s.sources as id, k (id)}
							{k ? ', ' : ''}<a
								class="underline decoration-line underline-offset-2 hover:text-ink"
								href="{base}/sources/#{id}">{SOURCE_BY_ID[id]?.publisher ?? id}</a
							>
						{/each}
					</p>
				</li>
			{/each}
		</ol>

		{#if t.reading.length}
			<section class="mt-14 border-t border-line pt-8" aria-labelledby="reading">
				<h2 id="reading" class="text-xl font-semibold">Reading these figures</h2>
				{#each t.reading as para (para)}
					<p class="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">{para}</p>
				{/each}
				<p class="mt-3 text-sm">
					<a
						class="underline decoration-line underline-offset-4 hover:text-accent"
						href="{base}/learn/limits/">Limits of the data</a
					>
				</p>
			</section>
		{/if}

		{#if t.missing.length}
			<section class="mt-10 border-t border-line pt-8" aria-labelledby="missing">
				<h2 id="missing" class="text-xl font-semibold">Not on the map yet</h2>
				<p class="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
					This commodity also passes through the stages below. No open national record of them has
					been added so far.
				</p>
				<ul class="mt-4 space-y-3">
					{#each t.missing as m (m.text)}
						{@const stage = STAGE_BY_ID[m.stage]}
						<li class="flex gap-3 text-sm leading-relaxed">
							<span
								class="mt-1.5 inline-block size-2.5 shrink-0 opacity-60"
								style:background={stage.color}
							></span>
							<span><span class="text-ink-muted">{stage.name}.</span> {m.text}</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</article>
</div>
