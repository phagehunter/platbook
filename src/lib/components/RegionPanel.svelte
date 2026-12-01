<script lang="ts">
	import ShareBar from '$lib/components/ShareBar.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { base } from '$app/paths';
	import CorrectionLink from '$lib/components/CorrectionLink.svelte';
	import { STAGE_BY_ID } from '$lib/config/stages';
	import { SOURCE_BY_ID } from '$lib/config/sources';
	import {
		fmtTons,
		topFlows,
		type FlowCommodity,
		type FlowData,
		type FlowIndex,
		type Zones
	} from '$lib/map/flows';

	let {
		zone,
		commodity,
		data,
		index,
		zones,
		year,
		onclose,
		onzone
	}: {
		zone: number;
		commodity: FlowCommodity;
		data: FlowData;
		index: FlowIndex;
		zones: Zones;
		year: number;
		onclose: () => void;
		onzone: (z: number) => void;
	} = $props();

	const stage = STAGE_BY_ID.distribution;
	const source = SOURCE_BY_ID['faf5'];
	const yi = $derived(Math.max(0, data.years.indexOf(year)));
	const flows = $derived(topFlows(data, yi, zone));
	const at = (rows: Record<string, number[]>) => rows[zone]?.[yi] ?? 0;
	const shipped = $derived(at(data.out));
	const received = $derived(at(data.in));
	const within = $derived(at(data.within));

	const partners = (rows: { o: number; d: number; t: number }[], side: 'o' | 'd') =>
		rows.slice(0, 6).map((r) => ({ zone: r[side], name: zones[r[side]]?.[0] ?? '', t: r.t }));
	const outRows = $derived(partners(flows.outbound, 'd'));
	const inRows = $derived(partners(flows.inbound, 'o'));
	const top = $derived(Math.max(1, ...outRows.map((r) => r.t), ...inRows.map((r) => r.t)));

	const trade = (rows: FlowData['imp']) =>
		rows
			.filter((r) => r[0] === zone && (r[2 + yi] as number) > 0)
			.map((r) => ({ name: index.world[r[1]] ?? '', t: r[2 + yi] as number }))
			.sort((a, b) => b.t - a.t);
	const imports = $derived(trade(data.imp));
	const exports = $derived(trade(data.exp));
	const sum = (rows: { t: number }[]) => rows.reduce((a, r) => a + r.t, 0);
</script>

{#snippet list(title: string, rows: { zone: number; name: string; t: number }[], color: string)}
	<div class="border-t border-line px-4 py-3">
		<h3 class="text-xs text-ink-muted">{title}</h3>
		{#if rows.length === 0}
			<p class="mt-1.5 text-sm text-ink-muted">None recorded for {year}.</p>
		{:else}
			<ol class="mt-2 space-y-1.5">
				{#each rows as r (r.zone)}
					<li class="text-sm">
						<button
							type="button"
							class="flex w-full items-baseline gap-2 text-left hover:text-accent"
							title="Open {r.name}"
							onclick={() => onzone(r.zone)}
						>
							<span class="min-w-0 flex-1 truncate">{r.name}</span>
							<span class="shrink-0 text-xs text-ink-muted tabular-nums">{fmtTons(r.t)}</span>
						</button>
						<span class="mt-0.5 block h-1 rounded-sm bg-surface-2">
							<span
								class="block h-1 rounded-sm"
								style:background={color}
								style:width="{Math.max(2, (r.t / top) * 100)}%"
							></span>
						</span>
					</li>
				{/each}
			</ol>
		{/if}
	</div>
{/snippet}

{#snippet world(title: string, rows: { name: string; t: number }[])}
	{#if rows.length}
		<div class="border-t border-line px-4 py-3">
			<h3 class="text-xs text-ink-muted">{title}</h3>
			<p class="mt-1.5 text-sm">{fmtTons(sum(rows))} in {year}</p>
			<dl class="mt-1.5 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
				{#each rows as r (r.name)}
					<dt class="text-ink-muted">{r.name}</dt>
					<dd class="text-right text-xs tabular-nums">{fmtTons(r.t)}</dd>
				{/each}
			</dl>
		</div>
	{/if}
{/snippet}

<aside
	class="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-panel sm:w-84"
	aria-label="Freight region details"
>
	<div class="flex items-start gap-3 p-4 pb-3">
		<span class="mt-1.5 inline-block size-2.5 shrink-0" style:background={stage.color}></span>
		<div class="min-w-0 flex-1">
			<h2 class="text-base leading-snug font-semibold break-words">{zones[zone]?.[0]}</h2>
			<p class="mt-0.5 text-xs text-ink-muted">
				{stage.name}. {commodity.label}, freight estimate for {year}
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
		<dl class="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 border-t border-line px-4 py-3 text-sm">
			<dt class="text-ink-muted">Shipped to other regions</dt>
			<dd class="text-right tabular-nums">{fmtTons(shipped)}</dd>
			<dt class="text-ink-muted">Received from other regions</dt>
			<dd class="text-right tabular-nums">{fmtTons(received)}</dd>
			<dt class="text-ink-muted">Moved within this region</dt>
			<dd class="text-right tabular-nums">{fmtTons(within)}</dd>
		</dl>

		{@render list('Largest destinations', outRows, '#fbbf24')}
		{@render list('Largest origins', inRows, '#60a5fa')}
		{@render world('Imports entering the country here', imports)}
		{@render world('Exports leaving the country here', exports)}
	</div>

	<div class="flex flex-wrap gap-2 border-t border-line px-4 py-2.5">
		<ShareBar
			title={`${zones[zone]?.[0] ?? 'Freight region'}: freight flows, ${commodity.label}, estimate for ${year}`}
			sources={[source?.publisher ?? '']}
		/>
	</div>

	{#if source}
		<p class="border-t border-line px-4 py-2 text-xs leading-relaxed text-ink-faint">
			Source: <a
				class="underline decoration-line underline-offset-2 hover:text-ink"
				href="{base}/sources/#{source.id}">{source.publisher}</a
			>
			<span class="mt-0.5 block"
				><CorrectionLink about={`${zones[zone]?.[0] ?? 'Freight region'}, freight flows`} /></span
			>
		</p>
	{/if}
</aside>
