<script lang="ts">
	import Key from '$lib/components/Key.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import { SOURCES } from '$lib/config/sources';
	import { STAGE_BY_ID, type StageId } from '$lib/config/stages';
	import { FACILITY_LAYERS } from '$lib/map/facilities';

	const layerNames = (ids: string[] = []) =>
		ids.map((id) => FACILITY_LAYERS.find((l) => l.id === id)?.label).filter(Boolean);
</script>

<Seo
	title="Sources"
	description="Every dataset on the map, with its publisher, the dates it describes, its license, and what it leaves out."
/>

<div class="h-full overflow-y-auto">
	<div class="mx-auto max-w-3xl px-4 py-10 sm:py-14">
		<h1 class="text-2xl font-semibold sm:text-3xl">Sources</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">
			Every dataset on this site is listed here with its publisher, the date it describes, its
			license, and what it leaves out. This page is generated from the same file that drives the
			data pipeline, so it lists exactly what the map shows.
		</p>

		<div class="mt-8 divide-y divide-line border-y border-line">
			{#each SOURCES as s (s.id)}
				{@const stage = s.stage ? STAGE_BY_ID[s.stage as StageId] : null}
				<article id={s.id} class="scroll-mt-6 py-7">
					<h2 class="text-lg leading-snug font-semibold">{s.name}</h2>
					<p class="mt-1 flex items-start gap-2 text-sm text-ink-muted">
						{#if stage}<Key color={stage.color} size={8} class="mt-[0.43em]" />{/if}
						<span class="min-w-0">{s.publisher}. {stage ? stage.name : 'Reference'}.</span>
					</p>
					<p class="mt-3 leading-relaxed">{s.role}</p>

					<dl class="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[9rem_1fr]">
						{#if layerNames(s.layers).length}
							<dt class="text-ink-muted">Map layers</dt>
							<dd>{layerNames(s.layers).join(', ')}</dd>
						{/if}
						<dt class="text-ink-muted">Describes</dt>
						<dd>{s.vintage}</dd>
						<dt class="text-ink-muted">Detail</dt>
						<dd>{s.granularity}</dd>
						{#if s.records}
							<dt class="text-ink-muted">Records</dt>
							<dd>{s.records}</dd>
						{/if}
						<dt class="text-ink-muted">Limits</dt>
						<dd class="leading-relaxed">{s.limits}</dd>
						<dt class="text-ink-muted">License</dt>
						<dd>{s.license}</dd>
						<dt class="text-ink-muted">Retrieved</dt>
						<dd>{s.retrieved}</dd>
						<dt class="text-ink-muted">Publisher page</dt>
						<dd class="min-w-0 break-words">
							<a
								class="underline decoration-line underline-offset-4 hover:text-accent"
								href={s.url}
								rel="noopener">{s.url}</a
							>
						</dd>
					</dl>
				</article>
			{/each}
		</div>
	</div>
</div>
