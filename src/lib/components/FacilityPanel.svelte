<script lang="ts">
	import ShareBar from '$lib/components/ShareBar.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { siteHistory, type Picked, type Props } from '$lib/map/facilities';
	import {
		loadOperators,
		operatorView,
		type Operators,
		type OperatorSite
	} from '$lib/map/operators';
	import { STAGE_BY_ID } from '$lib/config/stages';
	import { SOURCE_BY_ID } from '$lib/config/sources';
	import { base } from '$app/paths';
	import { dataJSON } from '$lib/data/fetch';
	import CorrectionLink from '$lib/components/CorrectionLink.svelte';

	let {
		picked,
		link,
		onclose,
		onaerial,
		onyear,
		onoperator,
		operatorShown = false
	}: {
		picked: Picked;
		link: string;
		onclose: () => void;
		onaerial: () => void;
		onyear: (y: number) => void;
		/** show, or with null stop showing, every plant listed under this plant's operator */
		onoperator?: (key: string | null) => void;
		operatorShown?: boolean;
	} = $props();

	const p = $derived(picked.props);
	const stage = $derived(STAGE_BY_ID[picked.layer.stage]);
	const source = $derived(SOURCE_BY_ID[picked.layer.source]);
	const text = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(v));

	/** The years of the federal ethanol plant lists, for the note under a plant's history. */
	let listYears = $state.raw<number[]>([]);
	$effect(() => {
		if (picked.layer.id === 'ethanol' && !listYears.length)
			dataJSON<{ years: { year: number }[] }>('ethanol-years.json').then(
				(d) => (listYears = d?.years.map((r) => r.year) ?? [])
			);
	});

	const num = (v: unknown) => Number(v).toLocaleString('en-US');
	const title = $derived(
		['permits', 'snap', 'farmersmarkets', 'foodhubs', 'farmdirect', 'fsisinactive'].includes(
			picked.layer.id
		)
			? text(p.name) || picked.layer.singular
			: text(p.company) || text(p.name) || picked.layer.singular
	);
	const where = $derived.by(() => {
		const id = picked.layer.id;
		if (picked.layer.fields) return [p.city || p.county, p.state].filter(Boolean).join(', ');
		if (
			[
				'fsis',
				'fsisinactive',
				'snap',
				'recalls',
				'farmersmarkets',
				'foodhubs',
				'farmdirect'
			].includes(id)
		)
			return [p.city, p.state].filter(Boolean).join(', ');
		if (id === 'permits')
			return [p.county ? `${p.county} County` : '', p.state].filter(Boolean).join(', ');
		return [p.name, p.state].filter(Boolean).join(', ');
	});

	const rows = $derived.by((): [string, string][] => {
		const id = picked.layer.id;
		let r: [string, string][] = [];
		if (picked.layer.fields) {
			r = picked.layer.fields.map(([label, prop, format]) => [
				label,
				p[prop] === undefined || p[prop] === ''
					? ''
					: format === 'n'
						? num(p[prop])
						: format === '$'
							? '$' + num(p[prop])
							: text(p[prop])
			]);
		} else if (id === 'ethanol') {
			r = [
				['Operator', text(p.company)],
				['Capacity', p.capacity_mgy ? `${p.capacity_mgy} million gallons a year` : 'Not published'],
				['Listed', `January 1, ${p.year}`]
			];
		} else if (id === 'biodiesel') {
			r = [
				['Operator', text(p.company)],
				['Capacity', p.capacity_mgy ? `${p.capacity_mgy} million gallons a year` : 'Not published'],
				['Listed', text(p.asof)]
			];
		} else if (id === 'permits') {
			r = [
				// Iowa lists every operation above a size threshold, with or without a permit
				[p.st === 'IA' ? 'State record number' : 'Permit', text(p.permit)],
				[p.st === 'IA' ? 'Operation type' : 'Permit type', text(p.permit_type)],
				['Animals', text(p.animals)],
				['Count basis', text(p.basis)],
				['Animal units', p.animal_units ? num(p.animal_units) : ''],
				[
					'Liquid waste',
					p.waste_liquid_gal ? `${num(p.waste_liquid_gal)} gallons reported for the year` : ''
				],
				[
					'Dry waste',
					p.waste_dry_tons ? `${num(p.waste_dry_tons)} tons reported for the year` : ''
				],
				['First permitted', text(p.since)],
				['Last inspected', text(p.inspected)]
			];
		} else if (id === 'snap') {
			r = [
				['Store type', text(p.type)],
				['Address', [p.street, p.city, p.state, p.zip].filter(Boolean).join(', ')],
				['County', text(p.county)]
			];
		} else if (id === 'fsisinactive') {
			r = [
				['Establishment', text(p.est)],
				['Also operated as', text(p.dba)],
				['Went inactive', text(p.ended)],
				['First grant of inspection', text(p.first)],
				['Activities at the time', text(p.activities)],
				['Size class', text(p.size)],
				['County', text(p.county)]
			];
		} else if (id === 'farmdirect') {
			r = [
				['Listed as', text(p.type)],
				['Address', text(p.address)],
				['Food assistance accepted', text(p.programs)],
				['Listing last updated', text(p.updated)]
			];
		} else if (id === 'farmersmarkets') {
			r = [
				['Address', text(p.address)],
				['Site', text(p.site)],
				['Indoors', text(p.indoor)],
				['Food assistance accepted', text(p.programs)],
				['SNAP card payment (EBT)', text(p.ebt)],
				['Listing last updated', text(p.updated)]
			];
		} else if (id === 'foodhubs') {
			r = [
				['Address', text(p.address)],
				['Established', text(p.since)],
				['Legal form', text(p.legal)],
				['Season', text(p.season)],
				['Services', text(p.services)],
				['Products', text(p.products)],
				['Sells to', text(p.sells_to)],
				['Food assistance accepted', text(p.programs)],
				['Listing last updated', text(p.updated)]
			];
		} else if (id === 'recalls') {
			r = [
				['Recalls begun', `${p.events} in ${p.year}`],
				['Products named', num(p.products)],
				['Most serious class', CLASS[Number(p.cls)] ?? ''],
				['ZIP code', text(p.zip)]
			];
		} else if (id === 'fsis') {
			r = [
				['Establishment', text(p.est)],
				['Also operates as', text(p.dba)],
				['Activities', text(p.activities)],
				['Size class', text(p.size)],
				['Slaughters', text(p.kills)],
				['Slaughtered in the past year', SLAUGHTER_VOLUME[Number(p.slaughter_volume)] ?? ''],
				['Processes', text(p.makes)],
				['Processed products a month', PROCESSING_VOLUME[Number(p.processing_volume)] ?? ''],
				['Address', [p.street, p.city, p.state, p.zip].filter(Boolean).join(', ')],
				['County', text(p.county)],
				['Grant date on record', text(p.granted)]
			];
		} else {
			r = Object.entries(p)
				.filter(([k]) => !k.startsWith('_'))
				.map(([k, v]) => [k, text(v)]);
		}
		return r.filter(([, v]) => v);
	});

	// FSIS volume classes, as defined in its documentation for the establishment supplement
	const SLAUGHTER_VOLUME: Record<number, string> = {
		1: 'Fewer than 1,000 animals',
		2: '1,000 to 9,999 animals',
		3: '10,000 to 99,999 animals',
		4: '100,000 to 9,999,999 animals',
		5: '10 million animals or more'
	};
	const PROCESSING_VOLUME: Record<number, string> = {
		1: 'Less than 10,000 pounds',
		2: '10,000 to 99,999 pounds',
		3: '100,000 to 999,999 pounds',
		4: '1 million to 9.9 million pounds',
		5: '10 million pounds or more'
	};
	const CLASS: Record<number, string> = { 1: 'Class I', 2: 'Class II', 3: 'Class III' };
	const CLASS_MEANING: Record<number, string> = {
		1: 'a reasonable chance of serious harm or death',
		2: 'a chance of temporary or reversible harm',
		3: 'not likely to cause harm'
	};
	interface RecallEvent {
		d: string;
		c: number;
		n: number;
		r: string;
		p: string;
		w: string;
		s: string;
	}
	const recallEvents = $derived.by((): RecallEvent[] => {
		if (picked.layer.id !== 'recalls' || !p.detail) return [];
		try {
			return JSON.parse(String(p.detail));
		} catch {
			return [];
		}
	});
	const longDate = (iso: string) =>
		iso
			? new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', {
					year: 'numeric',
					month: 'long',
					day: 'numeric'
				})
			: '';

	// Every plant filed under the same operator name in the year on view.
	let operators = $state.raw<Operators | null>(null);
	$effect(() => {
		if (picked.layer.id === 'ethanol' && !operators) loadOperators().then((o) => (operators = o));
	});
	const op = $derived(
		picked.layer.id === 'ethanol' && operators
			? operatorView(operators, String(p.id), Number(p.year))
			: null
	);
	const pct = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`;
	const siteLabel = (s: OperatorSite) => `${s[2]}, ${s[3]}`;

	// Years on record at this site, folded into runs of the same operator.
	let history: Props[] = $state([]);
	$effect(() => {
		const current = picked;
		history = [];
		if (current.layer.time && !current.props.approx)
			siteHistory(current).then((h) => current === picked && (history = h));
	});
	// The yearly lists spell one operator several ways ("Valero Renewable Fuels", "Valero Renewable Fuels LLC").
	const operatorKey = (name: string) =>
		name
			.toLowerCase()
			.replace(/\bresrcs\b/g, 'resources')
			.replace(/\bprcsg\b/g, 'processing')
			.replace(/[^a-z0-9 ]+/g, ' ')
			.replace(/\b(llc|llp|lllp|lp|inc|co|corp|corporation|company|ltd|the)\b/g, ' ')
			.replace(/\s+/g, ' ')
			.trim();
	const sameOperator = (a: string, b: string) => operatorKey(a) === operatorKey(b);
	const runs = $derived.by(() => {
		const out: { from: number; to: number; company: string; capFrom: number; capTo: number }[] = [];
		for (const h of history) {
			const last = out[out.length - 1];
			const y = Number(h.year);
			const cap = Number(h.capacity_mgy ?? 0);
			if (last && sameOperator(last.company, text(h.company)) && y === last.to + 1) {
				last.to = y;
				last.capTo = cap;
				last.company = text(h.company);
			} else out.push({ from: y, to: y, company: text(h.company), capFrom: cap, capTo: cap });
		}
		return out;
	});
</script>

<aside
	class="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-panel sm:w-84"
	aria-label="Facility details"
>
	<div class="flex items-start gap-3 p-4 pb-3">
		<span class="mt-1.5 inline-block size-2.5 shrink-0" style:background={stage.color}></span>
		<div class="min-w-0 flex-1">
			<h2 class="text-base leading-snug font-semibold break-words">{title}</h2>
			<p class="mt-0.5 text-xs text-ink-muted">
				{stage.name}. {picked.layer.singular}{where ? `, ${where}` : ''}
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
		<dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 border-t border-line px-4 py-3 text-sm">
			{#each rows as [k, v] (k)}
				<dt class="text-ink-muted">{k}</dt>
				<dd class="min-w-0 break-words">{v}</dd>
			{/each}
			<dt class="text-ink-muted">Location</dt>
			<dd class="font-mono text-xs leading-5">
				{picked.lngLat[1].toFixed(4)}, {picked.lngLat[0].toFixed(4)}
			</dd>
		</dl>

		{#if p.at}
			<p class="border-t border-line px-4 py-2.5 text-xs leading-relaxed text-ink-muted">
				{#if p.at === 'zip'}
					The list gives a ZIP code and no street address. This point marks the center of the ZIP
					code area{p.zip ? ' ' + p.zip : ''}.
				{:else if p.at === 'county'}
					The list gives a county and no address. This point marks the center of {text(p.county)}.
				{:else}
					The list gives no coordinates. This point marks the center of {text(p.city)}.
				{/if}
				Records that share a center are set slightly apart.
			</p>
		{/if}

		{#if p.approx}
			<p class="border-t border-line px-4 py-2.5 text-xs leading-relaxed text-ink-muted">
				This point marks the center of {text(p.name)}. The federal list for {p.year} gives the plant's
				city and no exact position.
			</p>
		{/if}

		{#if picked.layer.id === 'recalls'}
			<div class="border-t border-line px-4 py-3">
				<h3 class="text-xs text-ink-muted">
					Recalls begun in {p.year}
				</h3>
				<ol class="mt-2 space-y-3">
					{#each recallEvents as e, i (i)}
						<li class="text-sm leading-relaxed">
							<p class="text-ink-muted tabular-nums">
								{longDate(e.d)}, {CLASS[e.c]}, {e.n}
								{e.n === 1 ? 'product' : 'products'}{e.s ? `, ${e.s.toLowerCase()}` : ''}
							</p>
							<p class="mt-0.5 break-words">{e.r}</p>
							<p class="mt-0.5 text-xs break-words text-ink-muted">
								{e.n === 1 ? 'Product' : 'First product listed'}: {e.p}
							</p>
							{#if e.w}
								<p class="mt-0.5 text-xs break-words text-ink-faint">Distributed to: {e.w}</p>
							{/if}
						</li>
					{/each}
				</ol>
				{#if Number(p.events) > recallEvents.length}
					<p class="mt-2 text-xs text-ink-faint">
						The first {recallEvents.length} of {p.events} recalls are listed.
					</p>
				{/if}
				{#if history.length > 1}
					<p class="mt-3 text-xs text-ink-muted">
						Years with a recall by this firm:
						{#each history as h (h.year)}
							<button
								type="button"
								class="mr-1.5 tabular-nums underline decoration-line underline-offset-4 hover:text-ink {Number(
									h.year
								) === Number(p.year)
									? 'text-ink'
									: ''}"
								onclick={() => onyear(Number(h.year))}>{h.year}</button
							>
						{/each}
					</p>
				{/if}
			</div>
			<p class="border-t border-line px-4 py-2.5 text-xs leading-relaxed text-ink-muted">
				FDA defines {CLASS[Number(p.cls)]} as {CLASS_MEANING[Number(p.cls)]}. The report gives the
				recalling firm's mailing address, which can be an office. That address sets the point at the
				center of its ZIP code, moved slightly where several firms share one.
			</p>
		{/if}

		{#if op}
			<div class="border-t border-line px-4 py-3">
				<h3 class="text-xs text-ink-muted">Operator in {op.year}</h3>
				<p class="mt-1.5 text-sm leading-relaxed">
					{#if op.sites.length > 1}
						{op.name} is listed at {op.sites.length} plants with {num(Math.round(op.capacity))} million
						gallons a year, {pct(op.share)} of listed national capacity.
					{:else}
						{op.name} is listed at this plant only, {pct(op.share)} of listed national capacity.
					{/if}
					The four largest operators together hold {pct(op.top4)}.
				</p>
				{#if op.sites.length > 1 && onoperator}
					<button
						type="button"
						class="mt-2 rounded-md border border-line px-2 py-1.5 text-xs text-ink hover:bg-surface-2"
						aria-pressed={operatorShown}
						onclick={() => onoperator(operatorShown ? null : op.key)}
					>
						{operatorShown
							? 'Stop marking these plants'
							: `Mark all ${op.sites.length} plants on the map`}
					</button>
					{#if operatorShown}
						<p class="mt-2 text-xs leading-relaxed text-ink-muted">
							{op.sites.map(siteLabel).join('; ')}
						</p>
					{/if}
				{/if}
				<p class="mt-2 text-xs leading-relaxed text-ink-faint">
					Plants are grouped by the operator name filed in the federal list. A subsidiary filed
					under a different name is counted on its own.
				</p>
			</div>
		{/if}

		{#if picked.layer.id === 'ethanol' && runs.length > 0 && history.length > 1}
			<div class="border-t border-line px-4 py-3">
				<h3 class="text-xs text-ink-muted">This site in the yearly lists</h3>
				<ol class="mt-2 space-y-1.5">
					{#each runs as r (r.from)}
						<li class="grid grid-cols-[5.5rem_1fr] gap-x-2 text-sm">
							<button
								type="button"
								class="text-left text-ink-muted tabular-nums underline decoration-line underline-offset-4 hover:text-ink"
								title="Show {r.to} on the map"
								onclick={() => onyear(r.to)}
								>{r.from === r.to ? r.from : `${r.from} to ${r.to}`}</button
							>
							<span class="min-w-0">
								<span class="block break-words">{r.company}</span>
								<span class="block text-xs text-ink-faint tabular-nums">
									{r.capFrom === r.capTo ? `${r.capFrom}` : `${r.capFrom} to ${r.capTo}`} million gallons
									a year
								</span>
							</span>
						</li>
					{/each}
				</ol>
				{#if listYears.length && history.length < listYears.length}
					<p class="mt-2 text-xs leading-relaxed text-ink-faint">
						Listed in {history.length} of the {listYears.length} yearly lists from {listYears[0]} to
						{listYears[listYears.length - 1]}. A missing year can mean the plant was closed, not yet
						built, or listed under another city name.
					</p>
				{/if}
			</div>
		{/if}
	</div>

	<div class="flex flex-wrap gap-2 border-t border-line px-4 py-2.5">
		{#if !picked.layer.ring && !p.at}
			<button
				type="button"
				class="flex-1 rounded-md border border-line px-2 py-1.5 text-xs text-ink hover:bg-surface-2"
				onclick={onaerial}
			>
				View from above
			</button>
		{/if}
		<ShareBar
			{link}
			title={`${title}, ${picked.layer.singular}${where ? `, ${where}` : ''}`}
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
				><CorrectionLink about={String(picked.props.name ?? picked.layer.singular)} /></span
			>
		</p>
	{/if}
</aside>
