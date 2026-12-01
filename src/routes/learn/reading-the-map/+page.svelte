<script lang="ts">
	import { base } from '$app/paths';
	import Key from '$lib/components/Key.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import { SOURCE_BY_ID } from '$lib/config/sources';
	import { STAGES, type StageId } from '$lib/config/stages';
	import { FACILITY_LAYERS } from '$lib/map/facilities';

	/** What each stage holds today, beyond the point layers, which are read from the layer list. */
	const ALSO: Partial<Record<StageId, string[]>> = {
		inputs: ['Fertilizer and animal feed trade, under ports'],
		production: ['County figures from the Census of Agriculture'],
		byproducts: ['Hides, wool, and biodiesel trade, under ports'],
		distribution: ['Freight flows between regions', 'Imports and exports by customs port'],
		enduse: ['SNAP-authorized stores by county, 2005 to 2025'],
		people: ['H-2A farm jobs by county']
	};
	const onMap = (id: StageId) => [
		...FACILITY_LAYERS.filter((l) => l.stage === id).map((l) => l.label),
		...(ALSO[id] ?? [])
	];

	const TERMS: { term: string; text: string; source?: string }[] = [
		{
			term: 'Animal unit',
			text: 'A measure that some states use to size a feeding operation holding animals of different kinds and weights. Each state sets its own factors, so animal units from two states cannot be compared. Iowa lists every active operation of 300 animal units or more.',
			source: 'state-animal-permits'
		},
		{
			term: 'Census of Agriculture',
			text: 'A count of US farms that USDA takes every five years. The map holds the six censuses from 1997 to 2022. Totals are published by county, and no farm locations are published.',
			source: 'nass-census-of-agriculture'
		},
		{
			term: 'Customs port',
			text: 'A code that the Census Bureau uses to record where imports were unloaded and where exports left the country. One port can cover several terminals, airports, or border crossings.',
			source: 'census-port-trade'
		},
		{
			term: 'Establishment number',
			text: 'The number that USDA gives a plant when it grants inspection. It is printed on packages of meat, poultry, and egg products, and it can be typed into the search box after the letters EST.',
			source: 'fsis-mpi'
		},
		{
			term: 'Fiscal year',
			text: 'The federal budget year, which runs from October through September. H-2A job counts use it.',
			source: 'dol-h2a'
		},
		{
			term: 'Food hub',
			text: 'A business that gathers food from farms in its region and sells it on to stores, restaurants, and institutions. The hubs on the map entered their own listings in a USDA directory.',
			source: 'usda-local-food'
		},
		{
			term: 'Freight region',
			text: 'One of the 132 areas of the country used in the federal freight estimates. Large metropolitan areas are regions of their own. The rest of each state, or a whole state with no such area, forms another.',
			source: 'faf5'
		},
		{
			term: 'H-2A',
			text: 'A federal visa program for seasonal farm work. The map counts the jobs that the Department of Labor certified in each county. A certified job is permission to hire, and some are never filled.',
			source: 'dol-h2a'
		},
		{
			term: 'Head',
			text: 'A count of animals. Most livestock figures count animals on hand at the end of the census year. Broiler chickens are counted as birds sold during the year.',
			source: 'nass-census-of-agriculture'
		},
		{
			term: 'Inactive plant',
			text: 'A plant listed in the USDA directory of inactive establishments. The layer shows the year each plant went inactive.',
			source: 'fsis-mpi'
		},
		{
			term: 'Nameplate capacity',
			text: 'The volume that a fuel plant is built to produce in a year, as reported to the Energy Information Administration. A listed plant may be idle.',
			source: 'eia-ethanol-capacity'
		},
		{
			term: 'Self-listed',
			text: 'A record that a market, hub, or farm entered about itself in a voluntary directory. Nothing requires the listing to be kept current, and a site that never listed itself is absent.',
			source: 'usda-local-food'
		},
		{
			term: 'SNAP',
			text: 'The Supplemental Nutrition Assistance Program, the federal food benefit once called food stamps. A SNAP-authorized store is one that USDA has approved to accept the benefit. EBT is the card that a household uses to pay.',
			source: 'usda-snap-history'
		},
		{
			term: 'Withheld figure',
			text: 'A county total that exists and is unpublished. USDA withholds a figure when few farms report or when one farm accounts for most of it. In census tables it is marked (D).',
			source: 'nass-census-of-agriculture'
		}
	];

	const LINK = 'underline decoration-line underline-offset-4 hover:text-accent';
</script>

<Seo
	title="How to read the map"
	description="The eight stages of the agricultural system, what shading, points, and lines mean, how the year bar and the 50-mile view work, and a glossary of the terms the map uses."
/>

<div class="h-full overflow-y-auto">
	<article class="mx-auto max-w-3xl px-4 py-10 sm:py-14">
		<p class="text-sm text-ink-muted">
			<a class="underline decoration-line underline-offset-4 hover:text-ink" href="{base}/learn/"
				>Learn</a
			>
		</p>
		<h1 class="mt-2 text-2xl font-semibold sm:text-3xl">How to read the map</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">
			The map places public records about farming, processing, freight, trade, and food retail on
			one national view. This page explains its parts and the terms it uses.
		</p>

		<section class="mt-10" aria-labelledby="stages">
			<h2 id="stages" class="scroll-mt-6 text-xl font-semibold">Eight stages, eight colors</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				Every layer belongs to one stage of the system, and each stage has a color. A square in that
				color sits beside the stage wherever it is named, and points on the map carry the same
				color.
			</p>
			<ol class="mt-5 divide-y divide-line border-y border-line">
				{#each STAGES as s (s.id)}
					{@const held = onMap(s.id)}
					<li class="flex gap-3 py-4">
						<Key color={s.color} n={s.order} />
						<div class="min-w-0">
							<h3 class="font-semibold">{s.name}</h3>
							<p class="mt-0.5 text-sm leading-relaxed text-ink-muted">{s.description}</p>
							<p class="mt-1.5 text-sm leading-relaxed">
								{#if held.length}
									On the map: {held.join('; ')}.
								{:else}
									No layer has been added for this stage so far.
								{/if}
							</p>
						</div>
					</li>
				{/each}
			</ol>
			<p class="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">
				A stage has few layers where few open national records exist. The <a
					class={LINK}
					href="{base}/learn/limits/">Limits of the data</a
				> page lists what is missing.
			</p>
		</section>

		<section class="mt-10" aria-labelledby="marks">
			<h2 id="marks" class="scroll-mt-6 text-xl font-semibold">Shading, points, and lines</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				County shading shows one figure at a time, chosen under County figures in the layer list. A
				brighter county holds more of that item for each square mile of its land. Gray marks a
				county whose figure USDA withheld.
			</p>
			<p class="mt-3 max-w-2xl leading-relaxed">
				A point is one site named in a public file with a date: a plant, a feeding operation, a
				market, or a store. Layers with many thousands of sites use smaller points. A ring marks the
				mailing address of a firm that recalled food.
			</p>
			<p class="mt-3 max-w-2xl leading-relaxed">
				Lines appear with the two movement layers. Freight lines join regions of the country and
				carry estimated tons. Trade lines join a customs port to the countries it traded with and
				carry dollars.
			</p>
			<p class="mt-3 max-w-2xl leading-relaxed">
				Selecting a county, a point, a port, or a region opens a panel with its figures, its source,
				and buttons to copy a link or a citation.
			</p>
		</section>

		<section class="mt-10" aria-labelledby="year">
			<h2 id="year" class="scroll-mt-6 text-xl font-semibold">The year bar</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				The bar at the bottom of the map sets the year. Each dated layer moves to its latest year
				that falls on or before the chosen year, so a census layer set to 2020 shows the 2017
				census. The small squares under the bar mark the years held by each layer. Layers with a
				single date stay as they are, and the layer list shows that date.
			</p>
		</section>

		<section class="mt-10" aria-labelledby="near">
			<h2 id="near" class="scroll-mt-6 text-xl font-semibold">The 50-mile view</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				The search box takes a ZIP code, a city, or a county, draws a circle 50 miles around that
				place, and lists the sites on record inside. It also takes a state, the name of a plant, a
				customs port, or a freight region, and a plant number from a package.
			</p>
			<p class="mt-3 max-w-2xl leading-relaxed">
				A <a class={LINK} href="{base}/county/">county profile</a> gathers on a single page every figure
				that the map holds for one county, with a spreadsheet file of the figures.
			</p>
		</section>

		<section class="mt-10" aria-labelledby="terms">
			<h2 id="terms" class="scroll-mt-6 text-xl font-semibold">Terms</h2>
			<dl class="mt-4 divide-y divide-line border-y border-line">
				{#each TERMS as t (t.term)}
					{@const src = t.source ? SOURCE_BY_ID[t.source] : null}
					<div class="py-4 sm:grid sm:grid-cols-[11rem_1fr] sm:gap-6">
						<dt class="font-semibold">{t.term}</dt>
						<dd class="mt-1 text-sm leading-relaxed sm:mt-0">
							{t.text}
							{#if src}
								<a
									class="ml-1 text-xs text-ink-faint underline decoration-line underline-offset-2 hover:text-ink"
									href="{base}/sources/#{src.id}">{src.publisher}</a
								>
							{/if}
						</dd>
					</div>
				{/each}
			</dl>
		</section>
	</article>
</div>
