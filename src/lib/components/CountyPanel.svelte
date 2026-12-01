<script lang="ts">
	import ShareBar from '$lib/components/ShareBar.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { STAGE_BY_ID } from '$lib/config/stages';
	import {
		fmtNumber,
		isMoney,
		type AgData,
		type AgItem,
		type AgValue,
		type Counties
	} from '$lib/map/ag';
	import { stateName } from '$lib/search/lookup';
	import { base } from '$app/paths';
	import CorrectionLink from '$lib/components/CorrectionLink.svelte';

	let {
		fips,
		item,
		data,
		counties,
		year,
		onclose,
		onyear
	}: {
		fips: string;
		item: AgItem;
		data: AgData;
		counties: Counties;
		year: number | null;
		onclose: () => void;
		onyear: (y: number) => void;
	} = $props();

	// a series that is not about farms carries the stage it belongs to
	const stage = $derived(
		STAGE_BY_ID[
			item.stage ??
				(item.group === 'Food retail'
					? 'enduse'
					: item.group === 'People'
						? 'people'
						: item.group === 'Markets'
							? 'aggregation'
							: 'production')
		]
	);
	const info = $derived(counties[fips]);
	let state = $state('');
	$effect(() => {
		const st = info?.[1];
		if (st) stateName(st).then((n) => (state = n));
	});

	const rows = $derived(
		data.years.map((y, i) => {
			const v: AgValue = data.v[fips]?.[i] ?? null;
			const ops: AgValue = data.ops[fips]?.[i] ?? null;
			return {
				y,
				v,
				ops,
				per: typeof v === 'number' && typeof ops === 'number' && ops > 0 ? v / ops : null
			};
		})
	);
	const peak = $derived(Math.max(1, ...rows.map((r) => (typeof r.v === 'number' ? r.v : 0))));
	const current = $derived(rows.find((r) => r.y === year));
	const density = $derived(
		current && typeof current.v === 'number' && info ? current.v / info[2] : null
	);
	const anyWithheld = $derived(rows.some((r) => r.v === 'D' || r.ops === 'D'));
	const cell = (v: AgValue) =>
		v === 'D' ? 'withheld' : v === null ? 'no record' : Math.round(v).toLocaleString('en-US');
	const noun = $derived(item.unit);
	const plain = $derived(!!item.series);
	const money = $derived(isMoney(item));
	const sign = $derived(money ? '$' : '');
	// an item added up from two census rows has no count of farms
	const farms = $derived(!plain && !item.parts);
</script>

<aside
	class="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-panel sm:w-84"
	aria-label="County details"
>
	<div class="flex items-start gap-3 p-4 pb-3">
		<span class="mt-1.5 inline-block size-2.5 shrink-0" style:background={stage.color}></span>
		<div class="min-w-0 flex-1">
			<h2 class="text-base leading-snug font-semibold break-words">
				{info?.[0] ?? 'County'}{state ? `, ${state}` : ''}
			</h2>
			<p class="mt-0.5 text-xs text-ink-muted">
				{stage.name}. {item.label}, {item.series ? item.series.kind : 'Census of Agriculture'}
			</p>
		</div>
		<button
			type="button"
			class="-mt-1.5 -mr-1.5 grid size-9 shrink-0 place-items-center rounded text-ink-muted hover:bg-surface-2 hover:text-ink"
			aria-label="Close"
			onclick={onclose}
		>
			<Icon name="close" />
		</button>
	</div>

	<div class="min-h-0 flex-1 overflow-y-auto">
		{#if current}
			<div class="border-t border-line px-4 py-3">
				<p class="text-2xl leading-none font-semibold tabular-nums">
					{#if typeof current.v === 'number'}{sign}{Math.round(current.v).toLocaleString(
							'en-US'
						)}{:else if current.v === 'D'}Withheld{:else}No record{/if}
				</p>
				<p class="mt-1.5 text-xs leading-relaxed text-ink-muted">
					{#if typeof current.v === 'number'}
						{money ? 'in sales' : noun}
						{plain
							? `${item.series?.when} ${current.y}`
							: `in the ${current.y} census`}{#if density !== null}, or {sign}{fmtNumber(density)} per
							square mile of land{/if}.
					{:else if current.v === 'D'}
						USDA withheld the {current.y} figure for this county so that no single operation's numbers
						can be worked out.
					{:else if plain}
						The source has no figure for this county {item.series?.when}
						{current.y}. {item.note ?? ''}
					{:else}
						The {current.y} census has no row for this county.
					{/if}
				</p>
			</div>
		{/if}

		<div class="border-t border-line px-4 py-3">
			<table class="w-full text-sm">
				<thead>
					<tr class="text-left text-xs text-ink-muted">
						<th class="pb-1.5 font-normal">{plain ? 'Year' : 'Census'}</th>
						<th class="pb-1.5 text-right font-normal">{noun[0].toUpperCase() + noun.slice(1)}</th>
						{#if farms}
							<th class="pb-1.5 text-right font-normal">Farms</th>
							<th class="pb-1.5 text-right font-normal">Per farm</th>
						{/if}
					</tr>
				</thead>
				<tbody>
					{#each rows as r (r.y)}
						<tr class="border-t border-line/60 {r.y === year ? 'text-ink' : 'text-ink-muted'}">
							<td class="py-1.5">
								<button
									type="button"
									class="-my-1 inline-block py-1 tabular-nums underline decoration-line underline-offset-4 hover:text-ink"
									title="Show {r.y} on the map"
									onclick={() => onyear(r.y)}>{r.y}</button
								>
							</td>
							<td class="relative py-1.5 text-right tabular-nums">
								{#if typeof r.v === 'number'}
									<span
										class="absolute inset-y-1.5 right-0 rounded-sm opacity-15"
										style:background={stage.color}
										style:width="{Math.round((r.v / peak) * 100)}%"
									></span>
								{/if}
								<span class="relative">{typeof r.v === 'number' ? sign : ''}{cell(r.v)}</span>
							</td>
							{#if farms}
								<td class="py-1.5 text-right tabular-nums">{cell(r.ops)}</td>
								<td class="py-1.5 text-right tabular-nums"
									>{r.per === null ? '' : sign + fmtNumber(r.per)}</td
								>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
			{#if money && item.note}
				<p class="mt-2 text-xs leading-relaxed text-ink-faint">{item.note}</p>
			{/if}
			{#if anyWithheld}
				<p class="mt-2 text-xs leading-relaxed text-ink-faint">
					A withheld figure exists and is unpublished. USDA suppresses a county total when few
					operations report or when one of them accounts for most of it.
				</p>
			{/if}
			{#if fips.startsWith('09')}
				<p class="mt-2 text-xs leading-relaxed text-ink-faint">
					Connecticut is drawn with its eight former counties, the areas that the Census of
					Agriculture reports on through 2022. Since 2022 the Census Bureau publishes other
					statistics for nine planning regions there.
				</p>
			{/if}
		</div>
	</div>

	<div class="flex flex-wrap gap-2 border-t border-line px-4 py-2.5">
		<a
			class="flex-1 rounded-md border border-line px-2 py-1.5 text-center text-xs whitespace-nowrap text-ink hover:bg-surface-2"
			href="{base}/county/?c={fips}">County profile</a
		>
		<ShareBar
			title={`${info?.[0] ?? 'County'}${state ? `, ${state}` : ''}: ${item.label}`}
			sources={[item.series?.publisher ?? 'USDA National Agricultural Statistics Service']}
		/>
	</div>

	<p class="border-t border-line px-4 py-2 text-xs leading-relaxed text-ink-faint">
		Source: <a
			class="underline decoration-line underline-offset-2 hover:text-ink"
			href="{base}/sources/#{item.series?.source ?? 'nass-census-of-agriculture'}"
			>{item.series?.publisher ?? 'USDA National Agricultural Statistics Service'}</a
		>
		<span class="mt-0.5 block"
			><CorrectionLink
				about={`${info?.[0] ?? 'County'}, ${info?.[1] ?? ''}, county figures`}
			/></span
		>
	</p>
</aside>
