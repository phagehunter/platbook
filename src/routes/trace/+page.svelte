<script lang="ts">
	import { base } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
	import { STAGE_BY_ID } from '$lib/config/stages';

	let { data } = $props();
</script>

<Seo
	title="Trace a commodity"
	description="Follow corn, soybeans, hogs, cattle, chicken, eggs, or milk through the stages of the US agricultural system, with figures from public records and a map view for each step."
/>

<div class="h-full overflow-y-auto">
	<div class="mx-auto max-w-3xl px-4 py-10 sm:py-14">
		<h1 class="text-2xl font-semibold sm:text-3xl">Trace a commodity</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">
			Each trace follows one commodity through the stages of the system. Every figure is computed
			from the map's own data files, and each step opens a map view of what it describes. The end of
			each trace lists the stages that the map does not show yet.
		</p>

		<ul class="mt-8 divide-y divide-line border-y border-line">
			{#each data.traces as t (t.id)}
				<li>
					<a class="group block py-5" href="{base}/trace/{t.id}/">
						<h2 class="text-lg font-semibold group-hover:text-accent">{t.name}</h2>
						<p class="mt-1 text-sm leading-relaxed text-ink-muted">{t.summary}</p>
						<p class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-faint">
							{#each t.stages as s (s)}
								<span class="flex items-center gap-1.5 whitespace-nowrap">
									<span class="inline-block size-2" style:background={STAGE_BY_ID[s].color}
									></span>{STAGE_BY_ID[s].name}
								</span>
							{/each}
						</p>
					</a>
				</li>
			{/each}
		</ul>
	</div>
</div>
