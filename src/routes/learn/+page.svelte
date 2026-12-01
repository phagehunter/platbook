<script lang="ts">
	import { base } from '$app/paths';
	import Seo from '$lib/components/Seo.svelte';
</script>

<Seo
	title="Learn"
	description="Background pages for the map: how to read it, how to read a USDA inspection mark, consolidation in numbers, and the limits of the public records behind each layer."
/>

<div class="h-full overflow-y-auto">
	<div class="mx-auto max-w-3xl px-4 py-12">
		<h1 class="text-2xl font-semibold">Learn</h1>
		<p class="mt-3 text-ink-muted">Background for reading the map and using it in coursework.</p>
		<ul class="mt-8 divide-y divide-line border-y border-line">
			<li>
				<a class="group block py-5" href="{base}/learn/reading-the-map/">
					<h2 class="text-lg font-semibold group-hover:text-accent">How to read the map</h2>
					<p class="mt-1 text-sm leading-relaxed text-ink-muted">
						The eight stages and their colors, what shading, points, and lines mean, the year bar,
						the 50-mile view, and a glossary of the terms the map uses.
					</p>
				</a>
			</li>
			<li>
				<a class="group block py-5" href="{base}/learn/inspection-mark/">
					<h2 class="text-lg font-semibold group-hover:text-accent">
						Reading a USDA inspection mark
					</h2>
					<p class="mt-1 text-sm leading-relaxed text-ink-muted">
						How to find the plant number on a package of meat, poultry, or egg products and look up
						the plant on the map.
					</p>
				</a>
			</li>
			<li>
				<a class="group block py-5" href="{base}/learn/consolidation/">
					<h2 class="text-lg font-semibold group-hover:text-accent">Consolidation in numbers</h2>
					<p class="mt-1 text-sm leading-relaxed text-ink-muted">
						Farm counts and size classes since 1997, the share of slaughter held by the four largest
						packers since 1980, ethanol operators, crop seed, and food retail. Every figure is
						listed with the table it was read from.
					</p>
				</a>
			</li>
			<li>
				<a class="group block py-5" href="{base}/learn/limits/">
					<h2 class="text-lg font-semibold group-hover:text-accent">Limits of the data</h2>
					<p class="mt-1 text-sm leading-relaxed text-ink-muted">
						What the public records behind the map can and cannot show: withheld county figures,
						approximate locations, names as filed, modeled freight, and stages with no data yet.
					</p>
				</a>
			</li>
			<li>
				<a class="group block py-5" href="{base}/coverage/">
					<h2 class="text-lg font-semibold group-hover:text-accent">Coverage</h2>
					<p class="mt-1 text-sm leading-relaxed text-ink-muted">
						How many sites each layer holds in every state, which records were left off the map, and
						how much of each national farm figure the published counties add up to.
					</p>
				</a>
			</li>
			<li>
				<a class="group block py-5" href="{base}/county/">
					<h2 class="text-lg font-semibold group-hover:text-accent">County profiles</h2>
					<p class="mt-1 text-sm leading-relaxed text-ink-muted">
						A single page with every figure that the map holds for one county, and a spreadsheet
						file of those figures. Counties are chosen from a list, with no map needed.
					</p>
				</a>
			</li>
			<li>
				<a class="group block py-5" href="{base}/about/">
					<h2 class="text-lg font-semibold group-hover:text-accent">About Platbook</h2>
					<p class="mt-1 text-sm leading-relaxed text-ink-muted">
						What the site is for, the rules it follows, how current its data is, and how to cite it.
					</p>
				</a>
			</li>
		</ul>
	</div>
</div>
