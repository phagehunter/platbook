<script lang="ts">
	import { base } from '$app/paths';
	import Key from '$lib/components/Key.svelte';
	import Loading from '$lib/components/Loading.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import { isState, LAYER_SCOPE, loadCoverage, type Coverage } from '$lib/config/coverage';
	import { STAGE_BY_ID } from '$lib/config/stages';
	import { loadAgIndex, stageOf, type AgIndex } from '$lib/map/ag';
	import { FACILITY_LAYERS } from '$lib/map/facilities';

	let coverage = $state.raw<Coverage | null>(null);
	let agIndex = $state.raw<AgIndex | null>(null);
	let failed = $state(false);
	$effect(() => {
		Promise.all([loadCoverage(), loadAgIndex()]).then(([c, a]) => {
			coverage = c;
			agIndex = a;
			failed = !c;
		});
	});

	const LINK = 'underline decoration-line underline-offset-4 hover:text-accent';
	const int = (n: number) => n.toLocaleString('en-US');
	const REASON: Record<string, string> = {
		'no city match': 'city not in the Census files',
		'no ZIP or city match': 'ZIP code and city not in the Census files',
		'no county match': 'no county on record',
		'entries not read': 'entries that could not be read'
	};

	/** The point layers in the order of the layer list, each with its counts. */
	const layers = $derived(
		FACILITY_LAYERS.flatMap((l) => {
			const c = coverage?.layers.find((x) => x.id === l.id);
			return c ? [{ layer: l, c, stage: STAGE_BY_ID[l.stage] }] : [];
		})
	);
	const stateName = $derived(Object.fromEntries(coverage?.states ?? []));
	const statesWith = (states: Record<string, number>) =>
		Object.keys(states).filter((s) => stateName[s] && isState(s)).length;
	const partial = $derived(layers.filter((r) => r.c.covered));
	const names = (codes: string[]) => {
		const list = codes.map((c) => stateName[c] ?? c);
		return list.length < 3
			? list.join(' and ')
			: `${list.slice(0, -1).join(', ')}, and ${list[list.length - 1]}`;
	};
	const missing = (covered: string[]) =>
		(coverage?.states ?? []).map(([u]) => u).filter((u) => isState(u) && !covered.includes(u));

	const figures = $derived(
		(coverage?.figures ?? []).flatMap((f) => {
			const item = agIndex?.items.find((i) => i.id === f.id);
			return item ? [{ f, item, stage: STAGE_BY_ID[stageOf(item)] }] : [];
		})
	);
	const census = $derived(figures.filter((r) => !r.item.series));
	const other = $derived(figures.filter((r) => r.item.series));
	const share = (sum: number, national: number) => {
		const pct = (sum / national) * 100;
		// a decimal near the top, so that 99.7% does not read as all of it
		return `${pct >= 99.95 ? '100' : pct.toFixed(pct < 10 || pct > 99 ? 1 : 0)}%`;
	};
</script>

<Seo
	title="Coverage"
	description="How much each layer of the map holds: sites by state, records left off the map, counties with a figure, and the share of each national farm figure that the published counties add up to."
/>

<div class="h-full overflow-y-auto">
	<div class="mx-auto max-w-5xl px-4 py-10 sm:py-14">
		<p class="text-sm text-ink-muted">
			<a class="underline decoration-line underline-offset-4 hover:text-ink" href="{base}/learn/"
				>Learn</a
			>
		</p>
		<h1 class="mt-2 text-2xl font-semibold sm:text-3xl">Coverage</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">
			This page counts the records in each layer and shows the states where a layer has none. A
			blank area on the map can be read two ways: no site exists there, or no record of one has been
			added. The tables below help to tell the two apart.
		</p>

		{#if failed}
			<p class="mt-8 text-sm text-ink-muted">
				The coverage counts have not been built for this copy of the map.
			</p>
		{:else if !coverage}
			<Loading class="mt-8" label="Loading the coverage counts" />
		{:else}
			<section class="mt-12 border-t border-line pt-8" aria-labelledby="c-sites">
				<h2 id="c-sites" class="text-xl font-semibold">Site layers</h2>
				<p class="mt-1 max-w-2xl text-sm text-ink-muted">
					Each row is one layer of points. The count of states leaves out the District of Columbia
					and Puerto Rico. A layer that changes by year is counted in its latest year.
				</p>
				<div class="mt-4 overflow-x-auto">
					<table class="w-full min-w-[44rem] text-sm tabular-nums">
						<thead>
							<tr class="text-xs text-ink-muted">
								<th scope="col" class="py-1.5 pr-3 text-left font-normal">Layer</th>
								<th scope="col" class="px-2 py-1.5 text-left font-normal">What the source lists</th>
								<th scope="col" class="px-2 py-1.5 text-right font-normal">Sites on the map</th>
								<th scope="col" class="px-2 py-1.5 text-right font-normal">States with a site</th>
								<th scope="col" class="py-1.5 pl-3 text-left font-normal">Left off the map</th>
							</tr>
						</thead>
						<tbody>
							{#each layers as { layer, c, stage } (layer.id)}
								<tr class="border-t border-line align-top">
									<th scope="row" class="py-2 pr-3 text-left font-normal">
										<span class="flex items-start gap-2">
											<Key color={stage.color} size={8} class="mt-[0.43em]" />
											<span class="min-w-0">
												<a class={LINK} href="{base}/sources/#{layer.source}">{layer.label}</a>
												<span class="block text-xs text-ink-faint">{stage.name}</span>
											</span>
										</span>
									</th>
									<td class="px-2 py-2 text-left text-ink-muted">
										{LAYER_SCOPE[layer.id]?.scope ?? ''}
									</td>
									<td class="px-2 py-2 text-right whitespace-nowrap">
										{int(c.sites)}{#if c.year}<span class="block text-xs text-ink-faint"
												>in {c.year}</span
											>{/if}
									</td>
									<td class="px-2 py-2 text-right whitespace-nowrap">
										{statesWith(c.states)} of 50
										{#if c.covered}<span class="block text-xs text-ink-faint"
												>{c.covered.filter(isState).length} covered</span
											>{/if}
									</td>
									<td class="py-2 pl-3 text-left text-ink-muted">
										{#each Object.entries(c.left) as [why, n] (why)}
											<span class="block">{int(n)}, {REASON[why] ?? why}</span>
										{/each}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				{#each partial as { layer, c } (layer.id)}
					{@const out = missing(c.covered ?? [])}
					<p class="mt-4 max-w-2xl text-sm leading-relaxed text-ink-muted">
						{#if out.length > 25}
							The layer named "{layer.label}" holds records from {names(
								(c.covered ?? []).filter(isState)
							)}. Records from the other {out.length} states have not been added.
						{:else}
							The layer named "{layer.label}" has a source for {50 - out.length} of 50 states. No source
							file was found for {names(out)}.
						{/if}
					</p>
				{/each}
			</section>

			<section class="mt-12 border-t border-line pt-8" aria-labelledby="c-census">
				<h2 id="c-census" class="text-xl font-semibold">
					County figures from the Census of Agriculture
				</h2>
				<p class="mt-1 max-w-2xl text-sm text-ink-muted">
					USDA withholds a county figure when few farms report it or when one farm accounts for most
					of it. The last column divides the sum of the published counties by the national figure
					that USDA publishes. A low share means that much of the item sits in withheld counties.
				</p>
				<div class="mt-4 overflow-x-auto">
					<table class="w-full max-w-3xl min-w-[34rem] text-sm tabular-nums">
						<thead>
							<tr class="text-xs text-ink-muted">
								<th scope="col" class="py-1.5 pr-3 text-left font-normal">Item</th>
								<th scope="col" class="px-2 py-1.5 text-right font-normal">Census</th>
								<th scope="col" class="px-2 py-1.5 text-right font-normal"
									>Counties with a figure</th
								>
								<th scope="col" class="px-2 py-1.5 text-right font-normal">Counties withheld</th>
								<th scope="col" class="py-1.5 pl-3 text-right font-normal"
									>Share of the national figure</th
								>
							</tr>
						</thead>
						<tbody>
							{#each census as { f, item } (f.id)}
								<tr class="border-t border-line">
									<th scope="row" class="py-2 pr-3 text-left font-normal">
										<a class={LINK} href="{base}/?ag={f.id}">{item.label}</a>
									</th>
									<td class="px-2 py-2 text-right">{f.year}</td>
									<td class="px-2 py-2 text-right">{int(f.counties)}</td>
									<td class="px-2 py-2 text-right">{int(f.withheld)}</td>
									<td class="py-2 pl-3 text-right">{f.national ? share(f.sum, f.national) : ''}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>

			<section class="mt-12 border-t border-line pt-8" aria-labelledby="c-other">
				<h2 id="c-other" class="text-xl font-semibold">Other county figures</h2>
				<p class="mt-1 max-w-2xl text-sm text-ink-muted">
					These figures come from sources other than the Census of Agriculture. The map holds {int(
						coverage.counties
					)} counties. The business counts leave out any county that has fewer than three establishments
					in an industry, so more counties have such businesses than the table shows.
				</p>
				<div class="mt-4 overflow-x-auto">
					<table class="w-full max-w-3xl min-w-[30rem] text-sm tabular-nums">
						<thead>
							<tr class="text-xs text-ink-muted">
								<th scope="col" class="py-1.5 pr-3 text-left font-normal">Item</th>
								<th scope="col" class="px-2 py-1.5 text-left font-normal">Stage</th>
								<th scope="col" class="px-2 py-1.5 text-right font-normal">Year</th>
								<th scope="col" class="py-1.5 pl-3 text-right font-normal"
									>Counties with a figure</th
								>
							</tr>
						</thead>
						<tbody>
							{#each other as { f, item, stage } (f.id)}
								<tr class="border-t border-line">
									<th scope="row" class="py-2 pr-3 text-left font-normal">
										<a class={LINK} href="{base}/?ag={f.id}">{item.label}</a>
									</th>
									<td class="px-2 py-2 text-left whitespace-nowrap text-ink-muted">
										<Key color={stage.color} size={8} class="mr-1.5 inline-block" />{stage.name}
									</td>
									<td class="px-2 py-2 text-right">{f.year}</td>
									<td class="py-2 pl-3 text-right">{int(f.counties)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>

			<section class="mt-12 border-t border-line pt-8" aria-labelledby="c-states">
				<h2 id="c-states" class="text-xl font-semibold">Sites by state</h2>
				<p class="mt-1 max-w-2xl text-sm text-ink-muted">
					Each cell counts the sites of one layer in one state. An empty cell means that the layer
					has no site there. A shaded cell marks a state that the layer's source does not cover.
				</p>
				<div class="mt-4 overflow-x-auto">
					<table class="text-xs tabular-nums">
						<thead>
							<tr class="align-bottom text-ink-muted">
								<th scope="col" class="py-1.5 pr-3 text-left font-normal">State</th>
								{#each layers as { layer, stage } (layer.id)}
									<th scope="col" class="w-16 min-w-16 px-1.5 py-1.5 text-right font-normal">
										<Key color={stage.color} size={6} class="mb-1 ml-auto block" />
										{LAYER_SCOPE[layer.id]?.short ?? layer.label}
									</th>
								{/each}
							</tr>
						</thead>
						<tbody>
							{#each coverage.states as [usps, name] (usps)}
								<tr class="border-t border-line">
									<th scope="row" class="py-1.5 pr-3 text-left font-normal whitespace-nowrap"
										>{name}</th
									>
									{#each layers as { layer, c } (layer.id)}
										<td
											class="px-1.5 py-1.5 text-right {c.covered && !c.covered.includes(usps)
												? 'bg-surface-2'
												: ''}">{c.states[usps] ? int(c.states[usps]) : ''}</td
										>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>

			<p class="mt-10 max-w-2xl text-xs leading-relaxed text-ink-faint">
				Counts were made on {coverage.built}. The
				<a class={LINK} href="{base}/sources/">Sources</a> page gives the date and limits of each
				dataset, and
				<a class={LINK} href="{base}/learn/limits/">Limits of the data</a> explains what a point or a
				blank area can mean.
			</p>
		{/if}
	</div>
</div>
