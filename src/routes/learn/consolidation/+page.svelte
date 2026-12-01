<script lang="ts">
	import Key from '$lib/components/Key.svelte';
	import { base } from '$app/paths';
	import raw from '../../../../static/data/consolidation.json';
	import Seo from '$lib/components/Seo.svelte';
	import SeriesChart, { type Point } from '$lib/components/SeriesChart.svelte';
	import { SOURCE_BY_ID } from '$lib/config/sources';
	import { STAGE_BY_ID, type StageId } from '$lib/config/stages';

	interface Series {
		id: string;
		title: string;
		unit: string;
		measure: string;
		points: Point[];
		source: string;
		also?: string;
		from: string;
		note?: string;
	}
	interface Group {
		id: string;
		title: string;
		intro: string;
		series: Series[];
	}
	const groups = raw.groups as unknown as Group[];

	const STAGE: Record<string, StageId> = {
		farms: 'production',
		processors: 'transformation',
		fuel: 'byproducts',
		seed: 'inputs',
		retail: 'enduse'
	};
	const domain = (g: Group): [number, number] => {
		const xs = g.series.flatMap((s) => s.points.map((p) => p[0]));
		return [Math.floor(Math.min(...xs)), Math.ceil(Math.max(...xs))];
	};
	const fmt = (s: Series, v: number) => (s.unit === '%' ? `${v}%` : v.toLocaleString('en-US'));
	const when = (p: Point) => p[2] ?? String(p[0]);
	/** "124,889 in 1997 and 60,809 in 2022" */
	const span = (s: Series) => {
		const a = s.points[0];
		const b = s.points[s.points.length - 1];
		return s.points.length > 1
			? `${fmt(s, a[1])} in ${when(a)} and ${fmt(s, b[1])} in ${when(b)}`
			: `${fmt(s, a[1])} in ${when(a)}`;
	};
</script>

<Seo
	title="Consolidation in numbers"
	description="Published figures on the number and size of US farms, the share of slaughter held by the four largest packers, ethanol operators, crop seed, and food retail."
/>

<div class="h-full overflow-y-auto">
	<div class="mx-auto max-w-5xl px-4 py-10 sm:py-14">
		<p class="text-sm text-ink-muted">
			<a class="underline decoration-line underline-offset-4 hover:text-ink" href="{base}/learn/"
				>Learn</a
			>
		</p>
		<h1 class="mt-2 text-2xl font-semibold sm:text-3xl">Consolidation in numbers</h1>
		<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">
			These series track changes in the number and size of farms, plants, and companies in the food
			system. Each chart is one published series. Years with no published figure have no point, and
			nothing is filled in between them. The table under each chart lists every figure and where it
			was read.
		</p>

		{#each groups as g (g.id)}
			{@const stage = STAGE_BY_ID[STAGE[g.id]]}
			{@const d = domain(g)}
			<section class="mt-12 border-t border-line pt-8" aria-labelledby="g-{g.id}">
				<h2 id="g-{g.id}" class="flex items-start gap-2.5 text-xl font-semibold">
					<Key color={stage.color} class="mt-[0.45em]" />
					<span class="min-w-0"
						>{g.title}
						<span class="ml-1.5 text-xs font-normal whitespace-nowrap text-ink-muted"
							>{stage.name}</span
						></span
					>
				</h2>
				<p class="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">{g.intro}</p>

				<div class="mt-6 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
					{#each g.series as s (s.id)}
						{@const src = SOURCE_BY_ID[s.source]}
						{@const also = s.also ? SOURCE_BY_ID[s.also] : null}
						<figure class="flex flex-col">
							<figcaption>
								<h3 class="text-sm font-semibold">{s.title}</h3>
								<p class="mt-0.5 text-xs leading-relaxed text-ink-muted">{s.measure}</p>
							</figcaption>
							<div class="mt-3">
								<SeriesChart
									points={s.points}
									unit={s.unit}
									color={stage.color}
									domain={d}
									label="{s.measure}: {span(s)}"
								/>
							</div>
							<p class="mt-2 text-sm leading-relaxed">{span(s)}.</p>
							{#if s.note}
								<p class="mt-1.5 text-xs leading-relaxed text-ink-muted">{s.note}</p>
							{/if}
							<details class="mt-2 text-xs">
								<summary class="cursor-pointer text-ink-muted hover:text-ink">All figures</summary>
								<table class="mt-2 w-full tabular-nums">
									<tbody>
										{#each s.points as p (p[0])}
											<tr class="border-t border-line">
												<th scope="row" class="py-1 text-left font-normal text-ink-muted"
													>{when(p)}</th
												>
												<td class="py-1 text-right">{fmt(s, p[1])}</td>
											</tr>
										{/each}
									</tbody>
								</table>
								<p class="mt-2 leading-relaxed text-ink-faint">{s.from}</p>
							</details>
							<p class="mt-auto pt-3 text-xs leading-relaxed text-ink-faint">
								Source:
								{#if src}<a
										class="underline decoration-line underline-offset-2 hover:text-ink"
										href="{base}/sources/#{src.id}">{src.publisher}</a
									>{/if}{#if also}, <a
										class="underline decoration-line underline-offset-2 hover:text-ink"
										href="{base}/sources/#{also.id}">{also.publisher}</a
									>{/if}
							</p>
						</figure>
					{/each}
				</div>
			</section>
		{/each}
	</div>
</div>
