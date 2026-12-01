<script lang="ts">
	import { base } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
	import { SOURCE_BY_ID } from '$lib/config/sources';
	import ethanol from '../../../../static/data/ethanol-years.json';

	/** The latest yearly ethanol list: how many plants it has, and how many sit at a city center. */
	const eth = ethanol.years[ethanol.years.length - 1];

	/** Each section names the sources it draws on, so a reader can go to the full entry. */
	const SECTIONS: { id: string; title: string; text: string[]; sources: string[] }[] = [
		{
			id: 'records',
			title: 'What a point shows',
			text: [
				'Every site on the map comes from a public file with a date. A point shows that an agency listed a plant, a store, or a permit at that place on that date. It does not show that the site is operating today, how much it produces, or who owns it now.',
				'The year bar moves each dated layer to its latest year that falls on or before the chosen year. Layers with a single date, such as the 2021 biodiesel list, stay as they are and say so in the layer list.'
			],
			sources: ['eia-ethanol-capacity', 'eia-fuel-plants-2021', 'usda-snap-retailers']
		},
		{
			id: 'withheld',
			title: 'Figures that are withheld',
			text: [
				'USDA does not publish a county total when few farms report or when one farm accounts for most of it. Those counties are drawn in gray. A withheld county can be among the largest in the country.',
				"Because of this, adding up the counties gives less than USDA's published national total. The county map shows where production is. It should not be used to compute a national figure.",
				'Counts of businesses by county have a gap of their own. The Census Bureau file leaves out any county with fewer than three establishments in an industry, and those counties are drawn with no shading. An unshaded county can have none, one, or two.'
			],
			sources: ['nass-census-of-agriculture', 'census-cbp']
		},
		{
			id: 'farms',
			title: 'Farms are counted by county',
			text: [
				'By law, USDA keeps confidential the answers that each farm gives to the Census of Agriculture, and the census publishes no farm locations. This site shows farm totals by county, and shows an individual operation only where a state publishes its record or the farm has listed itself in a public directory.',
				'State records are on the map for Iowa, Michigan, Missouri, and North Carolina so far. Each state sets its own rules on which operations it lists, so the four are not comparable, and a state with no points has not been added yet.'
			],
			sources: ['nass-census-of-agriculture', 'state-animal-permits', 'usda-local-food']
		},
		{
			id: 'places',
			title: 'Places that are approximate',
			text: [
				`Some records give an address that is not the site itself. Food recalls carry the mailing address of the recalling firm, which can be an office, and each is drawn at the center of its ZIP code. Of the ${eth.plants} ethanol plants listed in ${eth.year}, ${eth.approx} are drawn at the center of their city because the yearly list gives no coordinates.`,
				'Livestock markets, hatcheries, milk plants, shellfish dealers, bonded packers, and live poultry dealers come from lists that give a city or a ZIP code and no coordinates. Each is drawn at the center of that city or ZIP code area, and farm gas projects at the center of their county. The panel for each point names its center. A record whose city is not in the Census place and town files is left off the map, and the Sources page gives the count for each list.',
				'Customs ports have no official map point. Land border ports use a federal point, most others sit at the center of the city in their name, and airports and large harbors were placed by hand. A customs port can cover several terminals under one code.'
			],
			sources: [
				'fda-food-enforcement',
				'eia-ethanol-capacity',
				'aphis-livestock-markets',
				'fda-icssl',
				'census-port-trade',
				'bts-border-ports'
			]
		},
		{
			id: 'names',
			title: 'Names as filed',
			text: [
				'Each plant is grouped under the operator name on its filing. Ownership through parent companies, joint ventures, and contracts is not traced. The share held by the largest operators can therefore be higher than the figure shown.'
			],
			sources: ['eia-ethanol-capacity']
		},
		{
			id: 'modeled',
			title: 'Figures that are modeled',
			text: [
				'Freight flows are estimates built from a survey of shippers and other sources. A flow joins two regions and does not say which road, rail line, or river was used.',
				'Every leg of a trip inside the country is counted. Grain appears twice in the totals when it is trucked to an elevator and then sent by rail to a port.'
			],
			sources: ['faf5']
		},
		{
			id: 'dollars',
			title: 'Dollars and groupings',
			text: [
				'Trade by port is given in dollars of the year named, with no adjustment for inflation. Part of any rise over time is a rise in prices.',
				'Freight and trade records use broad groups. Soybeans travel in a freight group with fruit and vegetables, and pork is counted with all meat at the level of detail used here. Each panel names the group it shows.'
			],
			sources: ['census-port-trade', 'faf5']
		},
		{
			id: 'missing',
			title: 'What is not here yet',
			text: [
				'Much of the system has no layer yet: grain elevators, feed mills, rendering plants, cold storage, food banks, and most of the people who work in the system. The layer list says where a stage has no sites so far.',
				'Recalls on the map are those of food regulated by FDA. Recalls of meat and poultry are issued by USDA, and no file of them has been added.',
				'An empty area on the map can mean that nothing is there, or that no open record has been added for it. The Sources page lists what each dataset covers and what it leaves out, and the Coverage page counts the sites of each layer in every state.'
			],
			sources: ['fda-food-enforcement']
		}
	];
</script>

<Seo
	title="Limits of the data"
	description="What the public records behind the map can and cannot show: withheld county figures, approximate locations, names as filed, modeled freight, and stages with no data yet."
/>

<div class="h-full overflow-y-auto">
	<article class="mx-auto max-w-3xl px-4 py-10 sm:py-14">
		<p class="text-sm text-ink-muted">
			<a class="underline decoration-line underline-offset-4 hover:text-ink" href="{base}/learn/"
				>Learn</a
			>
		</p>
		<h1 class="mt-2 text-2xl font-semibold sm:text-3xl">Limits of the data</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">
			The map is built from public records, and each kind of record has its own gaps. This page
			gathers the limits that matter most when reading the map or citing it in coursework.
		</p>

		{#each SECTIONS as s (s.id)}
			<section class="mt-10" aria-labelledby={s.id}>
				<h2 id={s.id} class="scroll-mt-6 text-xl font-semibold">{s.title}</h2>
				{#each s.text as para (para)}
					<p class="mt-3 max-w-2xl leading-relaxed">{para}</p>
				{/each}
				{#if s.sources.length}
					<p class="mt-3 text-xs leading-relaxed text-ink-faint">
						Full entries:
						{#each s.sources.filter((id) => SOURCE_BY_ID[id]) as id, k (id)}
							{k ? ', ' : ''}<a
								class="underline decoration-line underline-offset-2 hover:text-ink"
								href="{base}/sources/#{id}">{SOURCE_BY_ID[id].name}</a
							>
						{/each}
					</p>
				{/if}
			</section>
		{/each}
	</article>
</div>
