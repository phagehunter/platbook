<script lang="ts">
	import ShareBar from '$lib/components/ShareBar.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { base } from '$app/paths';
	import CorrectionLink from '$lib/components/CorrectionLink.svelte';
	import { STAGE_BY_ID } from '$lib/config/stages';
	import { SOURCE_BY_ID } from '$lib/config/sources';
	import {
		ARC_LIMIT,
		DIR_COLOR,
		fmtUSD,
		loadPortGoods,
		partners,
		type Dir,
		type PortGoods,
		type TradeData,
		type TradeGoods,
		type TradeIndex
	} from '$lib/map/trade';

	let {
		port,
		goods,
		data,
		index,
		year,
		country,
		onclose,
		oncountry,
		ongoods,
		dir,
		lines,
		onfit
	}: {
		port: string;
		goods: TradeGoods;
		data: TradeData;
		index: TradeIndex;
		year: number;
		country: string | null;
		onclose: () => void;
		/** show one country's trade on the map, in the given direction */
		oncountry: (code: string, dir: Dir) => void;
		ongoods: (id: string) => void;
		/** the direction the map is showing, which is the direction the lines are drawn for */
		dir: Dir;
		/** true when lines from this port are on the map */
		lines: boolean;
		onfit: () => void;
	} = $props();

	const stage = STAGE_BY_ID.distribution;
	const source = SOURCE_BY_ID['census-port-trade'];
	const info = $derived(index.ports[port]);
	const yi = $derived(Math.max(0, data.years.indexOf(year)));
	const total = (dir: Dir) => data[dir].p[port]?.[yi] ?? 0;

	const PLACED = [
		'This port is drawn at the border crossing point published by the Bureau of Transportation Statistics.',
		'This port is drawn at the center of the city or town in its name.',
		'This port was placed by hand at the airport, harbor, or crossing in its name.'
	];

	/** "92% by vessel, 1% by air, 7% by land or other means", by value */
	function modes(dir: Dir): string {
		const t = total(dir);
		if (!(t > 0)) return '';
		const ves = Math.min(t, data[dir].ves[port]?.[yi] ?? 0);
		const air = Math.min(t - ves, data[dir].air[port]?.[yi] ?? 0);
		const parts: [string, number][] = [
			['by vessel', ves / t],
			['by air', air / t],
			['by land or other means', (t - ves - air) / t]
		];
		return parts
			.map(([n, s]) => [n, Math.round(s * 100)] as [string, number])
			.filter(([, s]) => s > 0)
			.sort((a, b) => b[1] - a[1])
			.map(([n, s]) => `${s}% ${n}`)
			.join(', ');
	}

	const rows = (dir: Dir) =>
		partners(data, dir, port, yi)
			.slice(0, 8)
			.map((r) => ({ ...r, name: index.countries[r.code] ?? r.code }));
	const impRows = $derived(rows('imp'));
	const expRows = $derived(rows('exp'));

	let byGoods = $state.raw<{ port: string; doc: PortGoods } | null>(null);
	$effect(() => {
		const p = port;
		let stale = false;
		loadPortGoods(p).then((doc) => !stale && doc && (byGoods = { port: p, doc }));
		return () => (stale = true);
	});
	const goodsRows = (dir: Dir) => {
		const doc = byGoods?.port === port ? byGoods.doc : null;
		if (!doc) return [];
		return Object.entries(doc[dir])
			.map(([id, v]) => ({
				id,
				v: v[yi] ?? 0,
				name: index.goods.find((g) => g.id === id)?.label ?? id
			}))
			.filter((r) => r.v > 0)
			.sort((a, b) => b.v - a.v)
			.slice(0, 6);
	};
	const impGoods = $derived(goodsRows('imp'));
	const expGoods = $derived(goodsRows('exp'));
</script>

{#snippet bars(
	title: string,
	list: { key: string; name: string; v: number; on: boolean }[],
	color: string,
	pick: (key: string) => void,
	hint: string
)}
	{#if list.length}
		{@const top = Math.max(...list.map((r) => r.v))}
		<div class="border-t border-line px-4 py-3">
			<h3 class="text-xs text-ink-muted">{title}</h3>
			<ol class="mt-2 space-y-1.5">
				{#each list as r (r.key)}
					<li class="text-sm">
						<button
							type="button"
							class="flex w-full items-baseline gap-2 text-left hover:text-accent {r.on
								? 'font-semibold'
								: ''}"
							title="{hint} {r.name}"
							aria-pressed={r.on}
							onclick={() => pick(r.key)}
						>
							<span class="min-w-0 flex-1 truncate">{r.name}</span>
							<span class="shrink-0 text-xs text-ink-muted tabular-nums">{fmtUSD(r.v)}</span>
						</button>
						<span class="mt-0.5 block h-1 rounded-sm bg-surface-2">
							<span
								class="block h-1 rounded-sm"
								style:background={color}
								style:width="{Math.max(2, (r.v / top) * 100)}%"
							></span>
						</span>
					</li>
				{/each}
			</ol>
		</div>
	{/if}
{/snippet}

<aside
	class="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-panel sm:w-84"
	aria-label="Port details"
>
	<div class="flex items-start gap-3 p-4 pb-3">
		<span class="mt-1.5 inline-block size-2.5 shrink-0" style:background={stage.color}></span>
		<div class="min-w-0 flex-1">
			<h2 class="text-base leading-snug font-semibold break-words">{info?.[0]}</h2>
			<p class="mt-0.5 text-xs text-ink-muted">Customs port. {goods.label}, {year}</p>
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
			<dt class="text-ink-muted">Imports unloaded here</dt>
			<dd class="text-right tabular-nums">{total('imp') > 0 ? fmtUSD(total('imp')) : 'None'}</dd>
			{#if modes('imp')}
				<dd class="col-span-2 -mt-1 text-xs text-ink-faint">{modes('imp')}</dd>
			{/if}
			<dt class="text-ink-muted">Exports leaving here</dt>
			<dd class="text-right tabular-nums">{total('exp') > 0 ? fmtUSD(total('exp')) : 'None'}</dd>
			{#if modes('exp')}
				<dd class="col-span-2 -mt-1 text-xs text-ink-faint">{modes('exp')}</dd>
			{/if}
		</dl>

		{#if lines}
			<p class="border-t border-line px-4 py-2.5 text-xs leading-relaxed text-ink-muted">
				Lines on the map join this port to the {dir === 'imp'
					? 'countries that supplied its imports'
					: 'countries that received its exports'}, up to {ARC_LIMIT.port} of them.
				<button
					type="button"
					class="underline decoration-line underline-offset-2 hover:text-ink"
					onclick={onfit}>Zoom out to the lines</button
				>
			</p>
		{/if}

		{@render bars(
			'Imports by country of origin',
			impRows.map((r) => ({ key: r.code, name: r.name, v: r.v, on: country === r.code })),
			DIR_COLOR.imp,
			(c) => oncountry(c, 'imp'),
			'Show every port that received imports from'
		)}
		{@render bars(
			'Exports by country of destination',
			expRows.map((r) => ({ key: r.code, name: r.name, v: r.v, on: country === r.code })),
			DIR_COLOR.exp,
			(c) => oncountry(c, 'exp'),
			'Show every port that sent exports to'
		)}
		{#if impRows.length || expRows.length}
			<p class="px-4 pb-3 text-xs leading-relaxed text-ink-faint">
				The list leaves out a country that stayed under ${index.pairMin} million here in every year.
			</p>
		{/if}
		{@render bars(
			'Imports here by kind of goods',
			impGoods.map((r) => ({ key: r.id, name: r.name, v: r.v, on: goods.id === r.id })),
			DIR_COLOR.imp,
			ongoods,
			'Show the map for'
		)}
		{@render bars(
			'Exports here by kind of goods',
			expGoods.map((r) => ({ key: r.id, name: r.name, v: r.v, on: goods.id === r.id })),
			DIR_COLOR.exp,
			ongoods,
			'Show the map for'
		)}

		<p class="border-t border-line px-4 py-2.5 text-xs leading-relaxed text-ink-muted">
			{info ? PLACED[info[3]] : ''}
			A customs port can cover several terminals, airports, or crossings.
			{index.notice ?? ''}
		</p>
	</div>

	<div class="flex flex-wrap gap-2 border-t border-line px-4 py-2.5">
		<ShareBar
			title={`${info?.[0] ?? 'Customs port'}: imports and exports, ${goods.label}, ${year}`}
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
				><CorrectionLink about={`${info?.[0] ?? 'Port'}, imports and exports`} /></span
			>
		</p>
	{/if}
</aside>
