<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import SearchBox from '$lib/components/SearchBox.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import { SOURCE_BY_ID } from '$lib/config/sources';
	import { hitHref } from '$lib/search/href';
	import summary from '../../../../static/data/fsis-summary.json';

	const source = SOURCE_BY_ID['fsis-mpi'];
	const plants = (summary as { plants?: number }).plants;

	const LETTERS: [string, string][] = [
		['M', 'Meat'],
		['P', 'Poultry'],
		['G', 'Egg products'],
		['V', 'Voluntary inspection'],
		['I', 'Import inspection']
	];
	const LINK = 'underline decoration-line underline-offset-4 hover:text-accent';
</script>

<Seo
	title="Reading a USDA inspection mark"
	description="How to find the plant number on a package of meat, poultry, or egg products and look up the plant on the map."
/>

<div class="h-full overflow-y-auto">
	<article class="mx-auto max-w-3xl px-4 py-10 sm:py-14">
		<p class="text-sm text-ink-muted">
			<a class="underline decoration-line underline-offset-4 hover:text-ink" href="{base}/learn/"
				>Learn</a
			>
		</p>
		<h1 class="mt-2 text-2xl font-semibold sm:text-3xl">Reading a USDA inspection mark</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">
			Meat, poultry, and egg products from a federally inspected plant carry a USDA mark of
			inspection with the number of that plant. The number leads from a package to a point on the
			map.
		</p>

		<section class="mt-10" aria-labelledby="find">
			<h2 id="find" class="scroll-mt-6 text-xl font-semibold">The number on the package</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				The plant number, which USDA calls an establishment number, is printed inside the mark of
				inspection. It follows the abbreviation EST or a single letter, and some numbers end in a
				letter. The same kind of number is written in three ways:
			</p>
			<p class="mt-4 flex flex-wrap gap-2 font-mono text-sm">
				{#each ['EST. 969', 'P-7091A', 'M 267'] as n (n)}
					<span class="border border-line bg-surface px-2.5 py-1">{n}</span>
				{/each}
			</p>
		</section>

		<section class="mt-10" aria-labelledby="letters">
			<h2 id="letters" class="scroll-mt-6 text-xl font-semibold">The letter before the number</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				The letter names the plant's kind of inspection. One plant often holds several under the
				same number, most often M and P together.
			</p>
			<table class="mt-4 w-full max-w-xl text-sm">
				<tbody>
					{#each LETTERS as [l, what] (l)}
						<tr class="border-t border-line last:border-b">
							<th scope="row" class="w-12 py-2 text-left font-mono font-semibold">{l}</th>
							<td class="py-2 leading-relaxed">{what}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</section>

		<section class="mt-10" aria-labelledby="lookup">
			<h2 id="lookup" class="scroll-mt-6 text-xl font-semibold">Look up a plant</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				Type the number with EST or its letter in front. Five digits with nothing in front are read
				as a ZIP code. A company name also works.
			</p>
			<div class="mt-4 max-w-xl">
				<SearchBox
					large
					action="Find the plant"
					placeholder="EST 969, P-7091A, or a company name"
					onpick={(hit) => goto(hitHref(hit))}
				/>
			</div>
			<p class="mt-4 max-w-2xl leading-relaxed">
				The map opens on the plant and shows its name, its city, the kinds of animals that it
				slaughters or processes, and its volume class.{#if plants}
					The directory lists {plants.toLocaleString('en-US')} establishments.{/if}
			</p>
		</section>

		<section class="mt-10" aria-labelledby="limits">
			<h2 id="limits" class="scroll-mt-6 text-xl font-semibold">What the number leaves out</h2>
			<p class="mt-3 max-w-2xl leading-relaxed">
				The number identifies one establishment under federal inspection. It does not name the farms
				that supplied the animals.
			</p>
			<p class="mt-3 max-w-2xl leading-relaxed">
				An establishment is a grant of inspection at an address, so the directory also holds cold
				storage warehouses, importers, and sites that only label or certify product. A number on a
				package can lead to one of those.
			</p>
			<p class="mt-3 max-w-2xl leading-relaxed">
				The federal directory leaves out plants inspected by a state and custom plants exempt from
				inspection, so neither can be looked up here.
			</p>
			{#if source}
				<p class="mt-3 text-xs leading-relaxed text-ink-faint">
					Full entry:
					<a
						class="underline decoration-line underline-offset-2 hover:text-ink"
						href="{base}/sources/#{source.id}">{source.name}</a
					>
				</p>
			{/if}
			<p class="mt-6 text-sm">
				<a class={LINK} href="{base}/learn/reading-the-map/">How to read the map</a>
			</p>
		</section>
	</article>
</div>
