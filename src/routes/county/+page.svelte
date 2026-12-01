<script lang="ts">
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import Key from '$lib/components/Key.svelte';
	import Loading from '$lib/components/Loading.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import ShareBar from '$lib/components/ShareBar.svelte';
	import { SOURCE_BY_ID } from '$lib/config/sources';
	import { STAGE_BY_ID, type StageId } from '$lib/config/stages';
	import { dataJSON } from '$lib/data/fetch';
	import type { AgIndex } from '$lib/map/ag';
	import { LAYER_BY_ID } from '$lib/map/facilities';
	import { fmtUSD } from '$lib/map/trade';

	type Value = number | 'D' | null;
	interface Series {
		id: string;
		label: string;
		group: string;
		unit: string;
		years: number[];
		v: Value[];
		ops: Value[] | null;
	}
	interface Profile {
		fips: string;
		name: string;
		st: string;
		sqmi: number;
		center: [number, number];
		series: Series[];
		sites: { layer: string; label: string; n: number; names?: string[] }[];
		ports: { code: string; name: string; miles: number; imp: number; exp: number }[];
		portYear: number | null;
	}
	type StateRow = [name: string, usps: string, ...box: number[]];
	type Counties = Record<string, [name: string, st: string, sqmi: number]>;

	const CENSUS = 'nass-census-of-agriculture';
	const GROUP_STAGE: Record<string, StageId> = {
		'All farms': 'production',
		Livestock: 'production',
		Crops: 'production',
		'Food retail': 'enduse',
		Markets: 'aggregation',
		People: 'people'
	};

	let states = $state.raw<StateRow[]>([]);
	let counties = $state.raw<Counties>({});
	let agIndex = $state.raw<AgIndex | null>(null);
	let st = $state('');
	let fips = $state('');
	let profile = $state.raw<Profile | null>(null);
	let missing = $state(false);

	// The county is named in the address (?c=19153), so a profile can be linked and cited.
	$effect(() => {
		const c = page.url.searchParams.get('c') ?? '';
		fips = /^\d{5}$/.test(c) ? c : '';
	});
	$effect(() => {
		dataJSON<StateRow[]>('states.json').then((s) => (states = s ?? []));
		dataJSON<Counties>('counties.json').then((c) => (counties = c ?? {}));
		dataJSON<AgIndex>('ag/index.json').then((a) => (agIndex = a));
	});
	$effect(() => {
		const want = fips;
		missing = false;
		if (!want) {
			profile = null;
			return;
		}
		dataJSON<Profile>(`county/${want}.json`).then((p) => {
			if (want !== fips) return;
			profile = p;
			missing = !p;
			if (p) st = p.st;
		});
	});

	const inState = $derived(
		Object.entries(counties)
			.filter(([, c]) => c[1] === st)
			.sort((a, b) => a[1][0].localeCompare(b[1][0]))
	);
	const stateName = $derived(states.find((s) => s[1] === profile?.st)?.[0] ?? profile?.st ?? '');
	const title = $derived(profile ? `${profile.name}, ${stateName}` : 'County profile');
	const choose = (f: string) => {
		if (f) goto(`${base}/county/?c=${f}`, { noScroll: true, keepFocus: true });
	};

	// Census items carry a count of farms, apart from the sales total, which adds two census rows.
	const fromCensus = (s: Series) => !!s.ops || s.group === 'All farms';
	// Counts of businesses by industry come from one Census Bureau file and share one table.
	const isBusiness = (s: Series) => s.id.startsWith('cbp_');
	const census = $derived((profile?.series ?? []).filter(fromCensus));
	const business = $derived((profile?.series ?? []).filter(isBusiness));
	const other = $derived((profile?.series ?? []).filter((s) => !fromCensus(s) && !isBusiness(s)));
	const groups = $derived(
		[...new Set(census.map((s) => s.group))].map((g) => {
			const rows = census.filter((s) => s.group === g);
			const years = [...new Set(rows.flatMap((s) => s.years))].sort((a, b) => a - b);
			return { name: g, rows, years, unit: rows[0].unit };
		})
	);
	const at = (s: Series, y: number, of: Value[] | null = s.v): Value | undefined => {
		const i = s.years.indexOf(y);
		return i < 0 || !of ? undefined : of[i];
	};
	const cell = (v: Value | undefined) =>
		v === undefined
			? ''
			: v === 'D'
				? '(D)'
				: v === null
					? '–'
					: Math.round(v).toLocaleString('en-US');
	/** Dollar items in the tables are written short: $161 million. */
	const amount = (v: Value | undefined, unit: string) =>
		unit === 'dollars' && typeof v === 'number' ? fmtUSD(v / 1e6) : cell(v);
	const last = <T,>(a: T[]) => a[a.length - 1];
	const anyWithheld = $derived(
		census.some((s) => s.v.includes('D') || (s.ops ?? []).includes('D'))
	);
	const itemOf = (id: string) => agIndex?.items.find((i) => i.id === id);

	const mapLink = (extra = '') =>
		profile
			? `${base}/?${extra}near=${profile.center[1].toFixed(4)},${profile.center[0].toFixed(4)}&label=${encodeURIComponent(title)}`
			: `${base}/`;

	const publishers = $derived.by(() => {
		if (!profile) return [];
		const ids = new Set<string>();
		if (census.length) ids.add(CENSUS);
		for (const s of [...other, ...business]) ids.add(itemOf(s.id)?.series?.source ?? '');
		for (const s of profile.sites) ids.add(LAYER_BY_ID[s.layer]?.source ?? '');
		if (profile.ports.length) ids.add('census-port-trade');
		return [...ids].map((id) => SOURCE_BY_ID[id]).filter(Boolean);
	});

	/** One row per figure, so the file opens as a plain table in any spreadsheet program. */
	function csv() {
		const p = profile!;
		const rows: (string | number | null)[][] = [
			['county', 'state', 'fips', 'section', 'item', 'unit', 'year', 'value', 'farms']
		];
		const head = [p.name, p.st, p.fips];
		const out = (v: Value | undefined) => (v === 'D' ? 'withheld' : (v ?? null));
		for (const s of p.series)
			s.years.forEach((y, i) =>
				rows.push([...head, s.group, s.label, s.unit, y, out(s.v[i]), out(s.ops?.[i])])
			);
		for (const s of p.sites)
			rows.push([...head, 'Sites inside the county', s.label, 'sites', null, s.n, null]);
		for (const t of p.ports) {
			rows.push([...head, 'Nearest customs ports', t.name, 'miles', null, t.miles, null]);
			rows.push([
				...head,
				'Nearest customs ports',
				`${t.name}, imports`,
				'million dollars',
				p.portYear,
				t.imp,
				null
			]);
			rows.push([
				...head,
				'Nearest customs ports',
				`${t.name}, exports`,
				'million dollars',
				p.portYear,
				t.exp,
				null
			]);
		}
		const slug = `${p.name} ${p.st}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
		return { name: `platbook-${slug}-${p.fips}.csv`, rows };
	}

	const SELECT =
		'h-10 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink focus:border-accent focus:ring-1 focus:ring-accent';
	const BTN =
		'flex-1 rounded-md border border-line px-2 py-1.5 text-center text-xs whitespace-nowrap text-ink hover:bg-surface-2';
	const LINK = 'underline decoration-line underline-offset-4 hover:text-accent';
</script>

<Seo
	title={profile ? `${title}, county profile` : 'County profile'}
	description="Every figure on record for one US county: farm figures from each Census of Agriculture since 1997, stores, farm jobs, the sites inside its boundary, and the nearest customs ports."
/>

<div class="h-full overflow-y-auto">
	<div class="mx-auto max-w-5xl px-4 py-10 sm:py-14">
		<p class="text-sm text-ink-muted">
			<a class="underline decoration-line underline-offset-4 hover:text-ink" href="{base}/">Map</a>
		</p>
		<h1 class="mt-2 text-2xl font-semibold sm:text-3xl">{title}</h1>
		{#if profile}
			<p class="mt-2 text-sm text-ink-muted">
				County profile. {profile.sqmi.toLocaleString('en-US')} square miles of land.
			</p>
		{:else}
			<p class="mt-3 max-w-2xl leading-relaxed text-ink-muted">
				Choose a state and a county. The profile lists every figure that the map holds for that
				county: farm figures from each Census of Agriculture since 1997, stores and farm jobs, the
				sites inside its boundary, and the nearest customs ports.
			</p>
		{/if}

		<form
			class="mt-6 grid max-w-xl gap-3 sm:grid-cols-2"
			aria-label="Choose a county"
			onsubmit={(e) => e.preventDefault()}
		>
			<label class="block text-xs text-ink-muted">
				State
				<select class="{SELECT} mt-1" bind:value={st}>
					<option value="" disabled>Choose a state</option>
					{#each states as s (s[1])}<option value={s[1]}>{s[0]}</option>{/each}
				</select>
			</label>
			<label class="block text-xs text-ink-muted">
				County
				<select
					class="{SELECT} mt-1"
					disabled={!st}
					value={profile?.st === st ? fips : ''}
					onchange={(e) => choose(e.currentTarget.value)}
				>
					<option value="" disabled>{st ? 'Choose a county' : 'Choose a state first'}</option>
					{#each inState as [f, c] (f)}<option value={f}>{c[0]}</option>{/each}
				</select>
			</label>
		</form>

		{#if fips && !profile && !missing}
			<Loading class="mt-8" label="Loading the county profile" />
		{/if}
		{#if missing}
			<p class="mt-8 text-sm leading-relaxed text-ink-muted" role="status">
				No profile is on file for county number {fips}. Choose a county from the lists above.
			</p>
		{/if}

		{#if profile}
			<div class="mt-6 flex max-w-xl flex-wrap gap-2">
				<a class={BTN} href={mapLink(`c=${profile.fips}&`)}>Open on the map</a>
				<ShareBar {title} sources={publishers.map((s) => s.publisher)} {csv} />
			</div>

			{#each groups as g (g.name)}
				{@const stage = STAGE_BY_ID[GROUP_STAGE[g.name] ?? 'production']}
				<section class="mt-12 border-t border-line pt-8" aria-labelledby="g-{g.name}">
					<h2 id="g-{g.name}" class="flex items-start gap-2.5 text-xl font-semibold">
						<Key color={stage.color} class="mt-[0.45em]" />
						<span class="min-w-0"
							>{g.name}
							<span class="ml-1.5 text-xs font-normal whitespace-nowrap text-ink-muted"
								>{stage.name}</span
							></span
						>
					</h2>
					<p class="mt-1 text-sm text-ink-muted">
						Census of Agriculture, in {g.unit}. The last column counts the farms that reported the
						item in {last(g.years)}.
						{#if g.unit === 'dollars'}Dollars are those of each census year, with no adjustment for
							inflation. The first row adds the two below it, so it has no count of farms.{/if}
					</p>
					<div class="mt-4 overflow-x-auto">
						<table class="w-full min-w-[38rem] text-sm tabular-nums">
							<thead>
								<tr class="text-xs text-ink-muted">
									<th scope="col" class="py-1.5 pr-3 text-left font-normal">Item</th>
									{#each g.years as y (y)}
										<th scope="col" class="px-2 py-1.5 text-right font-normal">{y}</th>
									{/each}
									<th scope="col" class="py-1.5 pl-3 text-right font-normal">Farms</th>
								</tr>
							</thead>
							<tbody>
								{#each g.rows as s (s.id)}
									<tr class="border-t border-line">
										<th scope="row" class="py-2 pr-3 text-left font-normal">
											<a class={LINK} href={mapLink(`ag=${s.id}&c=${profile.fips}&`)}>{s.label}</a>
										</th>
										{#each g.years as y (y)}
											{@const v = at(s, y)}
											<td
												class="px-2 py-2 text-right {typeof v === 'number' ? '' : 'text-ink-faint'}"
												>{amount(v, s.unit)}</td
											>
										{/each}
										<td class="py-2 pl-3 text-right text-ink-muted"
											>{cell(at(s, last(g.years), s.ops))}</td
										>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</section>
			{/each}
			{#if census.length}
				<p class="mt-4 max-w-2xl text-xs leading-relaxed text-ink-faint">
					{#if anyWithheld}(D) marks a figure that USDA withheld so that no single farm's numbers
						can be worked out.{/if}
					A dash marks a census with no row for the county, and a blank marks a census whose figures for
					that item are not on the map. An item name opens its map.
				</p>
			{/if}

			{#if business.length}
				<section class="mt-12 border-t border-line pt-8" aria-labelledby="g-business">
					<h2 id="g-business" class="text-xl font-semibold">Businesses by industry</h2>
					<p class="mt-1 max-w-2xl text-sm text-ink-muted">
						Places of business with paid employees in {last(business[0].years)}, from the Census
						Bureau's County Business Patterns. An industry with fewer than three in the county is
						left out of the file and of this table.
					</p>
					<div class="mt-4 overflow-x-auto">
						<table class="w-full max-w-2xl text-sm tabular-nums">
							<thead>
								<tr class="text-xs text-ink-muted">
									<th scope="col" class="py-1.5 pr-3 text-left font-normal">Industry</th>
									<th scope="col" class="px-2 py-1.5 text-left font-normal">Stage</th>
									<th scope="col" class="py-1.5 pl-3 text-right font-normal">Establishments</th>
								</tr>
							</thead>
							<tbody>
								{#each business as s (s.id)}
									{@const stage = STAGE_BY_ID[itemOf(s.id)?.stage ?? 'production']}
									<tr class="border-t border-line">
										<th scope="row" class="py-2 pr-3 text-left font-normal">
											<a class={LINK} href={mapLink(`ag=${s.id}&c=${profile.fips}&`)}>{s.label}</a>
										</th>
										<td class="px-2 py-2 text-left whitespace-nowrap text-ink-muted">
											<Key color={stage.color} size={8} class="mr-1.5 inline-block" />{stage.name}
										</td>
										<td class="py-2 pl-3 text-right">{cell(last(s.v))}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</section>
			{/if}

			{#if other.length}
				<section class="mt-12 border-t border-line pt-8" aria-labelledby="g-other">
					<h2 id="g-other" class="text-xl font-semibold">Stores, farm jobs, and dealers</h2>
					<div class="mt-4 grid gap-x-10 gap-y-8 sm:grid-cols-2">
						{#each other as s (s.id)}
							{@const stage = STAGE_BY_ID[itemOf(s.id)?.stage ?? GROUP_STAGE[s.group] ?? 'enduse']}
							{@const item = itemOf(s.id)}
							<div>
								<h3 class="flex items-start gap-2 text-sm font-semibold">
									<Key color={stage.color} size={8} class="mt-[0.43em]" />
									<span class="min-w-0">
										<a class={LINK} href={mapLink(`ag=${s.id}&c=${profile.fips}&`)}>{s.label}</a>
										<span class="ml-1.5 text-xs font-normal whitespace-nowrap text-ink-muted"
											>{stage.name}</span
										>
									</span>
								</h3>
								<p class="mt-2 text-2xl leading-none font-semibold tabular-nums">
									{cell(last(s.v))}
								</p>
								<p class="mt-1.5 text-xs leading-relaxed text-ink-muted">
									{s.unit}
									{item?.series?.when ?? 'in'}
									{last(s.years)}{#if s.years.length > 1}; {cell(s.v[0])}
										{item?.series?.when ?? 'in'}
										{s.years[0]}{/if}.
								</p>
								{#if item?.note}
									<p class="mt-1.5 text-xs leading-relaxed text-ink-faint">{item.note}</p>
								{/if}
								{#if s.years.length > 2}
									<details class="mt-2 text-xs">
										<summary class="cursor-pointer text-ink-muted hover:text-ink">All years</summary
										>
										<table class="mt-2 w-full tabular-nums">
											<tbody>
												{#each s.years as y, i (y)}
													<tr class="border-t border-line">
														<th scope="row" class="py-1 text-left font-normal text-ink-muted"
															>{y}</th
														>
														<td class="py-1 text-right">{cell(s.v[i])}</td>
													</tr>
												{/each}
											</tbody>
										</table>
									</details>
								{/if}
							</div>
						{/each}
					</div>
				</section>
			{/if}

			<section class="mt-12 border-t border-line pt-8" aria-labelledby="g-sites">
				<h2 id="g-sites" class="text-xl font-semibold">Sites inside the county</h2>
				{#if profile.sites.length}
					<p class="mt-1 text-sm text-ink-muted">
						Points from the map's layers that fall inside the county boundary.
						<a class={LINK} href={mapLink()}>See them on the map</a>, with everything within 50
						miles of the center of the county.
					</p>
					<ul class="mt-4 divide-y divide-line border-y border-line">
						{#each profile.sites as s (s.layer)}
							{@const layer = LAYER_BY_ID[s.layer]}
							<li class="flex gap-3 py-3 text-sm">
								<Key color={STAGE_BY_ID[layer?.stage ?? 'production'].color} class="mt-1.5" />
								<div class="min-w-0 flex-1">
									<p class="flex items-baseline justify-between gap-4">
										<span>{s.label}</span>
										<span class="font-semibold tabular-nums">{s.n.toLocaleString('en-US')}</span>
									</p>
									{#if s.names?.length}
										<p class="mt-1 text-xs leading-relaxed text-ink-muted">
											{s.names.join('; ')}{s.names.length < s.n ? '; and others' : ''}
										</p>
									{/if}
								</div>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
						No point from the map's layers falls inside this county. That can mean that nothing is
						there, or that no open record has been added for it.
					</p>
				{/if}
			</section>

			{#if profile.ports.length}
				<section class="mt-12 border-t border-line pt-8" aria-labelledby="g-ports">
					<h2 id="g-ports" class="flex items-start gap-2.5 text-xl font-semibold">
						<Key color={STAGE_BY_ID.distribution.color} class="mt-[0.45em]" />
						<span class="min-w-0"
							>Nearest customs ports <span
								class="ml-1.5 text-xs font-normal whitespace-nowrap text-ink-muted"
								>{STAGE_BY_ID.distribution.name}</span
							></span
						>
					</h2>
					<p class="mt-1 max-w-2xl text-sm text-ink-muted">
						The three closest ports with farm and food trade in {profile.portYear}, by straight-line
						distance from the center of the county. Dollar figures cover all farm and food goods and
						are not adjusted for inflation.
					</p>
					<div class="mt-4 overflow-x-auto">
						<table class="w-full max-w-2xl text-sm tabular-nums">
							<thead>
								<tr class="text-xs text-ink-muted">
									<th scope="col" class="py-1.5 pr-3 text-left font-normal">Port</th>
									<th scope="col" class="px-2 py-1.5 text-right font-normal">Miles</th>
									<th scope="col" class="px-2 py-1.5 text-right font-normal">Imports</th>
									<th scope="col" class="py-1.5 pl-2 text-right font-normal">Exports</th>
								</tr>
							</thead>
							<tbody>
								{#each profile.ports as t (t.code)}
									<tr class="border-t border-line">
										<th scope="row" class="py-2 pr-3 text-left font-normal">
											<a class={LINK} href="{base}/?tr=all&tp={t.code}">{t.name}</a>
										</th>
										<td class="px-2 py-2 text-right">{t.miles.toLocaleString('en-US')}</td>
										<td class="px-2 py-2 text-right">{t.imp > 0 ? fmtUSD(t.imp) : 'none'}</td>
										<td class="py-2 pl-2 text-right">{t.exp > 0 ? fmtUSD(t.exp) : 'none'}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</section>
			{/if}

			<section class="mt-12 border-t border-line pt-8" aria-labelledby="g-sources">
				<h2 id="g-sources" class="text-xl font-semibold">Sources</h2>
				<ul class="mt-3 space-y-1.5 text-sm leading-relaxed">
					{#each publishers as s (s.id)}
						<li>
							<a class={LINK} href="{base}/sources/#{s.id}">{s.name}</a>
							<span class="text-ink-muted">, {s.publisher}</span>
						</li>
					{/each}
				</ul>
				<p class="mt-4 text-xs leading-relaxed text-ink-faint">
					<a
						class="underline decoration-line underline-offset-2 hover:text-ink"
						href="{base}/feedback/?about={encodeURIComponent(
							`${title}, county profile`
						)}&at={encodeURIComponent(`/county/?c=${profile.fips}`)}">Suggest a correction</a
					>
				</p>
			</section>
		{/if}
	</div>
</div>
