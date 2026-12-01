<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { onMount } from 'svelte';
	import type { Map as MLMap, MapMouseEvent } from 'maplibre-gl';
	import { replaceState } from '$app/navigation';
	import { base } from '$app/paths';
	import { browser } from '$app/environment';
	import Map from '$lib/components/Map.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import FacilityPanel from '$lib/components/FacilityPanel.svelte';
	import SearchBox from '$lib/components/SearchBox.svelte';
	import StartCard from '$lib/components/StartCard.svelte';
	import Survey from '$lib/components/Survey.svelte';
	import Loading from '$lib/components/Loading.svelte';
	import WalkCard from '$lib/components/WalkCard.svelte';
	import NearSummary from '$lib/components/NearSummary.svelte';
	import CountyPanel from '$lib/components/CountyPanel.svelte';
	import RegionPanel from '$lib/components/RegionPanel.svelte';
	import PortPanel from '$lib/components/PortPanel.svelte';
	import TimeBar, { type Track } from '$lib/components/TimeBar.svelte';
	import { STAGES, STAGE_BY_ID } from '$lib/config/stages';
	import { loadCoverage, type LayerCoverage } from '$lib/config/coverage';
	import { addCoverageMarks, markNote } from '$lib/map/coverage';
	import { dataJSON, loadManifest, LOAD_FAILED, type Manifest } from '$lib/data/fetch';
	import { circleBounds, type LngLat } from '$lib/geo';
	import { addBoundaries } from '$lib/map/boundaries';
	import {
		addAgLayer,
		censusYear,
		classColors,
		DEFAULT_AG,
		fmtNumber,
		isMoney,
		loadAgIndex,
		loadAgItem,
		loadCounties,
		showAg,
		pickCounty,
		setAgSelected,
		setAgVisible,
		stageOf,
		WITHHELD_COLOR,
		type AgData,
		type AgIndex,
		type Counties
	} from '$lib/map/ag';
	import { addImagery, setImageryVisible, AERIAL_ZOOM } from '$lib/map/imagery';
	import {
		addFlowLayers,
		drawFlows,
		fmtShare,
		fmtTons,
		loadFlowData,
		loadFlowIndex,
		loadZones,
		pickZone,
		setFlowsVisible,
		type FlowData,
		type FlowIndex,
		type Zones
	} from '$lib/map/flows';
	import { setNear } from '$lib/map/near';
	import {
		addTradeLayers,
		ARC_LIMIT,
		DIR_COLOR,
		drawArcs,
		drawPorts,
		fmtUSD,
		loadTrade,
		loadTradeIndex,
		pickPort,
		portValues,
		setTradeVisible,
		type Dir,
		type TradeData,
		type TradeIndex
	} from '$lib/map/trade';
	import {
		type FacilityLayer,
		FACILITY_LAYERS,
		LAYER_BY_ID,
		addFacilityLayer,
		findFacility,
		isAvailable,
		nearQuery,
		pickFacility,
		setFacilityLayerVisible,
		setHighlights,
		setSelected,
		setYears,
		shownYear,
		siteHistory,
		type NearItem,
		type Picked
	} from '$lib/map/facilities';
	import { loadOperators, type Operators } from '$lib/map/operators';
	import { search, type Hit } from '$lib/search/lookup';

	const RADIUS = 50;

	/** One row per year of the federal ethanol plant lists. */
	interface YearRow {
		year: number;
		plants: number;
		capacity_mgy: number;
		placed: number;
		approx: number;
	}

	/** One row per year of FDA food enforcement reports. */
	interface RecallYear {
		year: number;
		firms: number;
		events: number;
		products: number;
		class1: number;
	}

	let { data } = $props();

	let map = $state.raw<MLMap | undefined>();
	let manifest = $state.raw<Manifest | null>(null);
	let years = $state.raw<YearRow[]>([]);
	let recallYears = $state.raw<RecallYear[]>([]);
	let inactiveYears = $state.raw<{ year: number; plants: number }[]>([]);
	let ready = $state(false);
	/** true once the first view has finished drawing, which is when the page loader leaves */
	let settled = $state(false);
	let slow = $state(false);

	// Following a food: one of the traces, played step by step on the map
	let walkId = $state<string | null>(null);
	let walkStep = $state(0);
	const walk = $derived(data.walks.find((w) => w.id === walkId) ?? null);
	/** Set when a data file failed to arrive, as distinct from one that has not been built. */
	let loadFailed = $state(false);

	let year = $state(2025);
	let visible: Record<string, boolean> = $state(
		Object.fromEntries(FACILITY_LAYERS.map((l) => [l.id, l.defaultOn !== false]))
	);
	let aerial = $state(true);
	let near = $state.raw<{ label: string; center: LngLat; zip?: string } | null>(null);
	let nearItems = $state.raw<NearItem[] | null>(null);
	let picked = $state.raw<Picked | null>(null);
	let showStart = $state(false);
	let sheetOpen = $state(false);

	// County totals from the Census of Agriculture
	let agIndex = $state.raw<AgIndex | null>(null);
	let counties = $state.raw<Counties | null>(null);
	let agOn = $state(true);
	let agItemId = $state(DEFAULT_AG);
	let agLoaded = $state.raw<{ id: string; data: AgData } | null>(null);
	let county = $state<string | null>(null);
	const agItem = $derived(agIndex?.items.find((i) => i.id === agItemId) ?? null);
	const agData = $derived(agLoaded?.id === agItemId ? agLoaded.data : null);
	const agYear = $derived(agItem ? censusYear(agItem, year) : null);
	const agGroups = $derived([...new Set(agIndex?.items.map((i) => i.group) ?? [])]);
	const compact = (n: number) =>
		n >= 10000
			? `${Math.round(n / 1000)}k`
			: n >= 1000
				? `${(n / 1000).toFixed(1)}k`
				: fmtNumber(n);

	// Freight flows between regions, from the Freight Analysis Framework
	let flowIndex = $state.raw<FlowIndex | null>(null);
	let zones = $state.raw<Zones | null>(null);
	let flowsOn = $state(false);
	let flowId = $state('02');
	let flowLoaded = $state.raw<{ id: string; data: FlowData } | null>(null);
	let zone = $state<number | null>(null);
	const flowItem = $derived(flowIndex?.commodities.find((c) => c.id === flowId) ?? null);
	const flowData = $derived(flowLoaded?.id === flowId ? flowLoaded.data : null);
	const flowYear = $derived(flowIndex ? shownYear(flowIndex.years, year) : null);

	// Imports and exports by customs port, from the Census Bureau's port files
	let tradeIndex = $state.raw<TradeIndex | null>(null);
	let tradeOn = $state(false);
	let tradeId = $state('all');
	let tradeDir = $state<Dir>('imp');
	let tradeCty = $state('');
	let tradeLoaded = $state.raw<{ id: string; data: TradeData } | null>(null);
	let port = $state<string | null>(null);
	/** The box that holds the lines now drawn between ports and countries, if any. */
	let arcBox = $state.raw<[[number, number], [number, number]] | null>(null);
	const tradeItem = $derived(tradeIndex?.goods.find((g) => g.id === tradeId) ?? null);
	const tradeData = $derived(tradeLoaded?.id === tradeId ? tradeLoaded.data : null);
	const tradeYear = $derived(tradeIndex ? shownYear(tradeIndex.years, year) : null);
	const tradeYi = $derived(
		tradeIndex && tradeYear !== null ? tradeIndex.years.indexOf(tradeYear) : -1
	);
	const tradeGroups = $derived([
		...new Set(tradeIndex?.goods.filter((g) => g.group).map((g) => g.group) ?? [])
	]);
	/** Countries with any trade in this group and direction, largest first for the year in view. */
	const tradeCountries = $derived.by(() => {
		const names = tradeIndex?.countries;
		if (!tradeData || !names) return [];
		return Object.entries(tradeData[tradeDir].c)
			.map(([code, v]) => ({ code, v: tradeYi >= 0 ? v[tradeYi] : 0, name: names[code] ?? code }))
			.sort((a, b) => b.v - a.v || a.name.localeCompare(b.name));
	});
	/** Dollar value at the ports drawn, for the caption under the layer. */
	const tradeDrawn = $derived.by(() => {
		if (!tradeData || !tradeIndex || tradeYi < 0) return 0;
		let sum = 0;
		for (const [code, v] of portValues(tradeData, tradeDir, tradeYi, tradeCty || null))
			if (tradeIndex.ports[code]) sum += v;
		return sum;
	});
	const dirWord = (d: Dir) => (d === 'imp' ? 'imports' : 'exports');
	/** The largest ports in view, as a list that can be reached without pointing at the map. */
	const tradeTop = $derived.by(() => {
		const names = tradeIndex?.ports;
		if (!tradeData || !names || tradeYi < 0) return [];
		return [...portValues(tradeData, tradeDir, tradeYi, tradeCty || null)]
			.filter(([code, v]) => names[code] && v > 0)
			.sort((a, b) => b[1] - a[1])
			.slice(0, 12)
			.map(([code, v]) => ({ code, v, name: names[code][0] }));
	});

	const available = $derived(FACILITY_LAYERS.filter((l) => isAvailable(l, manifest)));

	/** Read aloud by screen readers when a details panel opens, since focus stays where it was. */
	const opened = $derived.by(() => {
		const name = picked
			? String(picked.props.name ?? picked.layer.singular)
			: port && tradeIndex
				? tradeIndex.ports[port]?.[0]
				: zone !== null && zones
					? zones[zone]?.[0]
					: county && counties?.[county]
						? `${counties[county][0]}, ${counties[county][1]}`
						: '';
		return name ? `Details shown for ${name}` : '';
	});
	const active = $derived(available.filter((l) => visible[l.id]));
	/** Counts for the layers whose source covers only some states, read after the first view. */
	let partial = $state.raw<Record<string, LayerCoverage>>({});
	const layersByStage = $derived(
		STAGES.map((s) => ({ stage: s, layers: FACILITY_LAYERS.filter((l) => l.stage === s.id) }))
	);
	/** The years each yearly layer has, and the one it shows for the year on the bar. */
	const layerYears = $derived<Record<string, number[]>>({
		ethanol: years.map((r) => r.year),
		recalls: recallYears.map((r) => r.year),
		fsisinactive: inactiveYears.map((r) => r.year)
	});
	const shown = $derived<Record<string, number | null>>(
		Object.fromEntries(Object.entries(layerYears).map(([id, ys]) => [id, shownYear(ys, year)]))
	);
	const ethanolOn = $derived(years.length > 0 && active.some((l) => l.id === 'ethanol'));
	const ethanolRow = $derived(years.find((r) => r.year === shown.ethanol));
	const recallsOn = $derived(recallYears.length > 0 && active.some((l) => l.id === 'recalls'));
	const recallRow = $derived(recallYears.find((r) => r.year === shown.recalls));

	// Every plant listed under one operator, marked on the map on request.
	let operators = $state.raw<Operators | null>(null);
	let operatorKey = $state<string | null>(null);
	const operatorSites = $derived(
		operatorKey && operators && shown.ethanol
			? (operators.ops[operatorKey]?.sites[String(shown.ethanol)] ?? [])
			: []
	);
	const tracks = $derived.by(() => {
		const t: (Track & { note: string })[] = [];
		if (agOn && agItem)
			t.push({
				label: 'County figures',
				color: STAGE_BY_ID[stageOf(agItem)].color,
				years: agItem.years,
				showing: agYear,
				note: agYear
					? agItem.series
						? `${agItem.label} by county, ${agItem.series.when} ${agYear}.`
						: `${agItem.label} by county, ${agYear} Census of Agriculture. The census is taken every five years.`
					: `${agItem.label} by county. This series begins in ${agItem.years[0]}.`
			});
		if (ethanolOn)
			t.push({
				label: 'Ethanol plants',
				color: STAGE_BY_ID.byproducts.color,
				years: years.map((r) => r.year),
				showing: ethanolRow ? ethanolRow.year : null,
				note: ethanolRow
					? `${ethanolRow.plants} fuel ethanol plants listed on January 1, ${ethanolRow.year}, with a combined capacity of ${(ethanolRow.capacity_mgy / 1000).toFixed(1)} billion gallons a year.`
					: `Ethanol plants are not shown for ${year}. The federal yearly lists begin in ${years[0].year}.`
			});
		if (flowsOn && flowIndex && flowItem) {
			const yi = flowYear === null ? -1 : flowIndex.years.indexOf(flowYear);
			t.push({
				label: 'Freight flows',
				color: STAGE_BY_ID.distribution.color,
				years: flowIndex.years,
				showing: flowYear,
				note:
					yi >= 0
						? `${flowItem.label}: an estimated ${fmtTons(flowItem.total[yi])} moved in ${flowYear}, ${Math.round((flowItem.within[yi] / flowItem.total[yi]) * 100)}% of it inside a single region.`
						: `Freight flows are not shown for ${year}. This edition of the estimates begins in ${flowIndex.years[0]}.`
			});
		}
		if (tradeOn && tradeIndex && tradeItem)
			t.push({
				label: 'Trade by port',
				color: STAGE_BY_ID.distribution.color,
				years: tradeIndex.years,
				showing: tradeYear,
				note:
					tradeYi >= 0
						? `${tradeItem.label}: ${fmtUSD(tradeItem.imp[tradeYi])} imported and ${fmtUSD(tradeItem.exp[tradeYi])} exported in ${tradeYear}, in dollars of that year.`
						: `Trade by port is not shown for ${year}. The port files on this site begin in ${tradeIndex.years[0]}.`
			});
		if (inactiveYears.length && active.some((l) => l.id === 'fsisinactive')) {
			const row = inactiveYears.find((r) => r.year === shown.fsisinactive);
			t.push({
				label: 'Plants that went inactive',
				color: STAGE_BY_ID.transformation.color,
				years: inactiveYears.map((r) => r.year),
				showing: row ? row.year : null,
				note: row
					? `${row.plants} federally inspected plants went inactive in ${row.year}${row.year === inactiveYears[0].year || row.year === inactiveYears[inactiveYears.length - 1].year ? ', a partial year in this file' : ''}. The federal list reaches back three years.`
					: `Plants that went inactive are not shown for ${year}. The federal list begins in ${inactiveYears[0].year}.`
			});
		}
		if (recallsOn)
			t.push({
				label: 'FDA food recalls',
				color: STAGE_BY_ID.transformation.color,
				years: recallYears.map((r) => r.year),
				showing: recallRow ? recallRow.year : null,
				note: recallRow
					? `${recallRow.firms} firms began ${recallRow.events} food recalls in ${recallRow.year}${recallRow.year === recallYears[0].year || recallRow.year === recallYears[recallYears.length - 1].year ? ', a partial year in this file' : ''}. ${recallRow.class1} were Class I, the most serious.`
					: `FDA food recalls are not shown for ${year}. This file begins in ${recallYears[0].year}.`
			});
		return t;
	});
	const yearSpan = $derived.by(() => {
		const all = tracks.flatMap((t) => t.years);
		return all.length ? { min: Math.min(...all), max: Math.max(...all) } : null;
	});

	const link = $derived(
		picked
			? `${location.origin}${base}/?f=${picked.layer.id}~${picked.props.id}~${picked.lngLat[1].toFixed(4)}~${picked.lngLat[0].toFixed(4)}`
			: ''
	);

	const wide = () => window.innerWidth >= 640;
	const pad = () =>
		wide()
			? { left: 352, right: 56, top: 32, bottom: 200 }
			: { left: 16, right: 16, top: 76, bottom: 110 };

	// What the address bar asked for. The hash is read here, before the map mounts and writes its own.
	const hadHash = browser && location.hash.length > 1;
	let wanted: {
		near?: string;
		label?: string;
		f?: string;
		y?: number;
		ag?: string;
		c?: string;
		fl?: string;
		z?: number;
		tr?: string;
		td?: string;
		tc?: string;
		tp?: string;
		walk?: string;
		ws?: number;
		hash: boolean;
	} = {
		hash: hadHash
	};

	onMount(async () => {
		window.addEventListener(LOAD_FAILED, () => (loadFailed = true));
		const q = new URLSearchParams(location.search);
		wanted = {
			near: q.get('near') ?? undefined,
			label: q.get('label') ?? undefined,
			f: q.get('f') ?? undefined,
			y: Number(q.get('y')) || undefined,
			ag: q.get('ag') ?? undefined,
			c: q.get('c') ?? undefined,
			fl: q.get('fl') ?? undefined,
			z: Number(q.get('z')) || undefined,
			tr: q.get('tr') ?? undefined,
			td: q.get('td') ?? undefined,
			tc: q.get('tc') ?? undefined,
			tp: q.get('tp') ?? undefined,
			walk: q.get('walk') ?? undefined,
			ws: Number(q.get('ws')) || undefined,
			hash: hadHash
		};
		showStart =
			!wanted.near && !wanted.f && !wanted.fl && !wanted.tr && !wanted.walk && !wanted.hash;
		setTimeout(() => (slow = true), 15000);
		// What the first view needs comes first: the list of tiles, county names and areas, and the
		// year ranges. The freight and trade indexes belong to layers that start switched off, so
		// they wait until the map is drawn, unless the address asks for one of those layers.
		const movement = () => Promise.all([loadFlowIndex(), loadZones(), loadTradeIndex()]);
		const early = wanted.fl || wanted.tr ? movement() : null;
		const [m, y, ag, co, rc, iy] = await Promise.all([
			loadManifest(),
			dataJSON<{ years: YearRow[] }>('ethanol-years.json'),
			loadAgIndex(),
			loadCounties(),
			dataJSON<{ years: RecallYear[] }>('recall-years.json'),
			dataJSON<{ years: { year: number; plants: number }[] }>('fsis-inactive-years.json')
		]);
		const [fi, zs, ti] = early ? await early : [null, null, null];
		if (!early)
			afterFirstView = () =>
				movement().then(([fi, zs, ti]) => {
					if (ti) tradeIndex = ti;
					if (fi && zs) {
						flowIndex = fi;
						zones = zs;
					}
				});
		if (ti) {
			tradeIndex = ti;
			if (wanted.tr && ti.goods.some((g) => g.id === wanted.tr)) {
				tradeId = wanted.tr;
				tradeOn = true;
				if (wanted.td === 'e') tradeDir = 'exp';
				if (wanted.tc && ti.countries[wanted.tc]) tradeCty = wanted.tc;
				if (wanted.tp && ti.ports[wanted.tp]) port = wanted.tp;
			}
		}
		if (fi && zs) {
			flowIndex = fi;
			zones = zs;
			if (wanted.fl && fi.commodities.some((c) => c.id === wanted.fl)) {
				flowId = wanted.fl;
				flowsOn = true;
				if (wanted.z && zs[wanted.z]) zone = wanted.z;
			}
		}
		manifest = m;
		years = y?.years ?? [];
		recallYears = rc?.years ?? [];
		inactiveYears = iy?.years ?? [];
		agIndex = ag;
		counties = co;
		if (wanted.ag === 'off' || !ag) agOn = false;
		else if (wanted.ag && ag.items.some((i) => i.id === wanted.ag)) agItemId = wanted.ag;
		// a copy of the data built without the opening item starts on the first item it has
		else if (!ag.items.some((i) => i.id === agItemId)) agItemId = ag.items[0]?.id ?? agItemId;
		const last = Math.max(years.length ? years[years.length - 1].year : 0, ...(ag?.years ?? [0]));
		const first = Math.min(years.length ? years[0].year : 9999, ...(ag?.years ?? [9999]));
		// A shared link may name a year that only the recall reports reach.
		const lastAny = Math.max(
			last,
			...recallYears.map((r) => r.year),
			...inactiveYears.map((r) => r.year),
			...(ti?.years ?? [])
		);
		year = wanted.y && wanted.y >= first && wanted.y <= lastAny ? wanted.y : last;
		start();
	});

	let afterFirstView: (() => void) | null = null;

	function onmap(m: MLMap) {
		map = m;
		start();
	}

	/** Runs once, when both the map and the manifest are in hand. */
	async function start() {
		if (ready || !map || !manifest) return;
		const m = map;
		addImagery(m);
		addBoundaries(m);
		addAgLayer(m);
		addFlowLayers(m);
		addTradeLayers(m);
		for (const l of available) addFacilityLayer(m, l, visible[l.id]);
		// The dimming mask sits above the points, so sites outside the circle recede with the map.
		setNear(m, null);
		setSelected(m, null);
		setHighlights(m, []);
		setYears(m, shown);
		m.on('click', (e: MapMouseEvent) => {
			// A facility under the pointer wins, then a port; otherwise the county beneath it opens.
			// With freight flows on, the map answers with the freight region in place of the county.
			const f = pickFacility(m, e.point);
			select(f);
			const p = f || !tradeOn ? null : pickPort(m, e.point);
			port = p;
			zone = f || p || !flowsOn ? null : pickZone(m, e.point);
			county = f || p || flowsOn || !agOn ? null : pickCounty(m, e.point);
		});
		if (wanted.c && counties?.[wanted.c]) county = wanted.c;
		ready = true;
		loadCoverage().then((c) => {
			if (!c) return;
			partial = Object.fromEntries(c.layers.filter((l) => l.covered).map((l) => [l.id, l]));
			addCoverageMarks(m, c, visible);
		});
		// The loader leaves when the first view has drawn, or after a few seconds on a slow line.
		const settle = () => {
			if (settled) return;
			settled = true;
			afterFirstView?.();
		};
		m.once('idle', settle);
		setTimeout(settle, 6000);
		if (wanted.walk && data.walks.some((w) => w.id === wanted.walk))
			startWalk(wanted.walk, (wanted.ws ?? 1) - 1);

		if (wanted.near) {
			if (/^\d{5}$/.test(wanted.near)) {
				const hit = (await search(wanted.near))[0];
				if (hit?.kind === 'zip') enterNear(hit.label, hit.center, !wanted.hash, wanted.near);
			} else {
				const [lat, lon] = wanted.near.split(',').map(Number);
				if (Number.isFinite(lat) && Number.isFinite(lon))
					enterNear(wanted.label ?? 'this point', [lon, lat], !wanted.hash);
			}
		}
		if (wanted.f) {
			const [layerId, id, lat, lon] = wanted.f.split('~');
			const layer = LAYER_BY_ID[layerId];
			const p = layer && (await findFacility(layer, id, [Number(lon), Number(lat)]));
			if (p) {
				select(p);
				if (!wanted.hash && !wanted.near) m.jumpTo({ center: p.lngLat, zoom: 9.5, padding: pad() });
			}
		}
	}

	function enterNear(label: string, center: LngLat, move = true, zip?: string) {
		if (!map) return;
		near = { label, center, zip };
		nearItems = null;
		showStart = false;
		sheetOpen = false; // phones: show the map first, with a one-line count above it
		select(null);
		setNear(map, center, RADIUS);
		if (move) map.fitBounds(circleBounds(center, RADIUS), { padding: pad(), duration: 900 });
	}

	/** Move the map to the view a step describes, given as the query part of a map address. */
	function applyView(view: string) {
		if (!map) return;
		const q = new URLSearchParams(view.replace(/^\?/, ''));
		select(null);
		county = zone = port = null;
		tradeCty = '';
		const ag = q.get('ag');
		if (ag === 'off') agOn = false;
		else if (ag && agIndex?.items.some((i) => i.id === ag)) {
			agItemId = ag;
			agOn = true;
		}
		const fl = q.get('fl');
		flowsOn = !!fl;
		if (fl) flowId = fl;
		const tr = q.get('tr');
		tradeOn = !!tr;
		if (tr) {
			tradeId = tr;
			tradeDir = q.get('td') === 'e' ? 'exp' : 'imp';
		}
		const [lat, lon] = (q.get('near') ?? '').split(',').map(Number);
		if (Number.isFinite(lat) && Number.isFinite(lon)) {
			enterNear(q.get('label') ?? 'this point', [lon, lat], false);
			map.fitBounds(circleBounds([lon, lat], RADIUS), { padding: pad(), duration: 1800 });
		} else {
			clearNear();
			map.fitBounds(
				[
					[-124.8, 24.5],
					[-66.9, 49.4]
				],
				{ padding: pad(), duration: 1800 }
			);
		}
	}

	function startWalk(id: string, step = 0) {
		const w = data.walks.find((x) => x.id === id);
		if (!w) return;
		showStart = false;
		sheetOpen = false;
		if (!walkId) beforeWalk = { ...visible };
		walkId = id;
		goWalk(Math.min(Math.max(step, 0), w.steps.length - 1));
	}
	function goWalk(step: number) {
		const w = data.walks.find((x) => x.id === walkId);
		if (!w?.steps[step]) return;
		walkStep = step;
		// Each step shows the site layers it names, or failing that the layers of its own stage, and
		// fades the others out.
		const { stage, layers } = w.steps[step];
		showSites((l) => (layers ? layers.includes(l.id) : l.stage === stage && l.defaultOn !== false));
		// a step with no view of its own keeps the view of the step before it
		const view = w.steps
			.slice(0, step + 1)
			.reverse()
			.find((x) => x.view)?.view;
		if (view) applyView(view);
	}
	function endWalk() {
		walkId = null;
		// the site layers return to how the reader had them
		const was = beforeWalk;
		if (was) showSites((l) => !!was[l.id]);
		beforeWalk = null;
	}
	let beforeWalk: Record<string, boolean> | null = null;
	function showSites(want: (l: FacilityLayer) => boolean) {
		for (const l of available) {
			const on = want(l);
			if (visible[l.id] === on) continue;
			visible[l.id] = on;
			if (map) setFacilityLayerVisible(map, l.id, on);
		}
	}

	function clearNear() {
		near = null;
		nearItems = null;
		if (map) setNear(map, null);
	}

	function select(p: Picked | null) {
		picked = p;
		if (p) county = null;
		if (p) zone = null;
		if (p) port = null;
		if (p?.layer.slimTiles && !('_full' in p.props)) {
			// The tiles hold only a name and a category; read the whole record from the cell files.
			findFacility(p.layer, String(p.props.id), p.lngLat).then((full) => {
				if (full && picked === p) picked = { ...full, props: { ...full.props, _full: 1 } };
			});
		}
		if (map) setSelected(map, p?.lngLat ?? null);
		const y = p?.layer.time && Number(p.props[p.layer.time.field]);
		if (y && y !== shown[p.layer.id]) year = y;
		// Marked plants stay marked while the reader moves among plants of the same operator.
		if (
			operatorKey &&
			(p?.layer.id !== 'ethanol' || operators?.ids[String(p.props.id)] !== operatorKey)
		)
			operatorKey = null;
	}

	/** Zoom out until every line between ports and countries is in view. */
	function fitArcs() {
		if (!map || !arcBox) return;
		map.fitBounds(arcBox, {
			padding: { ...pad(), ...(port && window.innerWidth >= 1100 ? { right: 372 } : {}) },
			duration: 900,
			maxZoom: 6
		});
	}

	async function showOperator(key: string | null) {
		operators ??= await loadOperators();
		operatorKey = key;
		const sites = key && operators ? (operators.ops[key]?.sites[String(shown.ethanol)] ?? []) : [];
		if (!map || sites.length < 2) return;
		const lons = sites.map((s) => s[0]);
		const lats = sites.map((s) => s[1]);
		map.fitBounds(
			[
				[Math.min(...lons), Math.min(...lats)],
				[Math.max(...lons), Math.max(...lats)]
			],
			{
				// keep the plants clear of the open panel on the right where the window has room
				padding: { ...pad(), ...(window.innerWidth >= 1100 ? { right: 372 } : {}) },
				duration: 900,
				maxZoom: 8
			}
		);
	}

	function onpick(hit: Exclude<Hit, { kind: 'note' }>) {
		if (!map) return;
		showStart = false;
		if (hit.kind === 'state') {
			clearNear();
			map.fitBounds(hit.bounds, { padding: pad(), duration: 900 });
		} else if (hit.kind === 'est' || hit.kind === 'site') {
			const layer = LAYER_BY_ID[hit.kind === 'site' ? hit.layer : 'fsis'];
			findFacility(layer, hit.id, hit.center).then((p) => {
				if (!p || !map) return;
				if (!visible[layer.id]) toggle(layer.id);
				select(p);
				map.flyTo({ center: p.lngLat, zoom: 10.5, padding: pad() });
			});
		} else if (hit.kind === 'port') {
			select(null);
			tradeOn = true;
			county = zone = null;
			port = hit.code;
			map.flyTo({ center: hit.center, zoom: Math.max(map.getZoom(), 5.5), padding: pad() });
		} else if (hit.kind === 'zone') {
			select(null);
			flowsOn = true;
			county = port = null;
			zone = hit.zone;
			map.flyTo({ center: hit.center, zoom: Math.max(map.getZoom(), 5.5), padding: pad() });
		} else {
			enterNear(
				hit.label,
				hit.center,
				true,
				hit.kind === 'zip' ? hit.label.replace('ZIP ', '') : undefined
			);
		}
	}

	function toggle(id: string) {
		visible[id] = !visible[id];
		if (map) setFacilityLayerVisible(map, id, visible[id]);
		if (picked?.layer.id === id && !visible[id]) select(null);
	}

	function viewFromAbove() {
		if (!map || !picked) return;
		aerial = true;
		map.flyTo({ center: picked.lngLat, zoom: AERIAL_ZOOM, padding: pad(), duration: 1800 });
	}

	// Year bar -> map filter, and keep an open yearly facility on the chosen year.
	$effect(() => {
		const sh = shown;
		if (!ready || !map) return;
		setYears(map, sh);
		const p = picked;
		const y = p ? sh[p.layer.id] : null;
		if (p?.layer.time && Number(p.props[p.layer.time.field]) !== y) {
			siteHistory(p).then((h) => {
				if (picked !== p) return;
				const same = h.find((r) => Number(r.year) === y);
				select(same && !p.props.approx ? { ...p, props: same } : null);
			});
		}
	});

	$effect(() => {
		if (ready && map) setImageryVisible(map, aerial);
	});

	$effect(() => {
		const sites = operatorSites;
		if (ready && map) setHighlights(map, visible.ethanol ? sites.map((s) => [s[0], s[1]]) : []);
	});

	// County totals: load the chosen item, then color the counties for the census year in view.
	$effect(() => {
		const id = agItemId;
		if (!agIndex || !agOn || agLoaded?.id === id) return;
		let stale = false;
		loadAgItem(id).then((d) => !stale && d && (agLoaded = { id, data: d }));
		return () => (stale = true);
	});
	$effect(() => {
		if (!ready || !map) return;
		const show = agOn && !!agItem && !!agData && !!counties;
		if (show) showAg(map, agItem!, agData!, agYear, counties!);
		setAgVisible(map, show);
		setAgSelected(map, show ? county : null);
	});

	// Freight flows: load the chosen commodity, then draw its largest flows for the year in view.
	$effect(() => {
		const id = flowId;
		if (!flowIndex || !flowsOn || flowLoaded?.id === id) return;
		let stale = false;
		loadFlowData(id).then((d) => !stale && d && (flowLoaded = { id, data: d }));
		return () => (stale = true);
	});
	$effect(() => {
		if (!ready || !map) return;
		const show = flowsOn && !!flowData && !!zones && flowYear !== null;
		if (show) drawFlows(map, flowData!, zones!, flowData!.years.indexOf(flowYear!), zone);
		setFlowsVisible(map, show);
		if (!flowsOn && zone !== null) zone = null;
	});

	// Trade by port: load the chosen goods, then size each port for the year, direction, and country.
	$effect(() => {
		const id = tradeId;
		if (!tradeIndex || !tradeOn || tradeLoaded?.id === id) return;
		let stale = false;
		loadTrade(id).then((d) => !stale && d && (tradeLoaded = { id, data: d }));
		return () => (stale = true);
	});
	$effect(() => {
		if (!ready || !map) return;
		const show = tradeOn && !!tradeData && !!tradeIndex && tradeYi >= 0;
		if (show) drawPorts(map, tradeIndex!, tradeData!, tradeDir, tradeYi, tradeCty || null);
		// lines for the open port, or for the chosen country when no port is open
		arcBox = show
			? drawArcs(map, tradeIndex!, tradeData!, tradeDir, tradeYi, port, tradeCty || null)
			: null;
		setTradeVisible(map, show);
		if (!tradeOn && port !== null) port = null;
	});
	// A country chosen for one kind of goods may have no trade in the next one.
	$effect(() => {
		if (tradeCty && tradeData && !tradeData[tradeDir].c[tradeCty]) tradeCty = '';
	});
	// The white ring marks the open port, as it does an open facility.
	$effect(() => {
		const at = port ? tradeIndex?.ports[port] : null;
		if (!ready || !map || picked) return;
		setSelected(map, at ? [at[1], at[2]] : null);
	});

	// Keep the year inside the span of the layers that are switched on.
	$effect(() => {
		const span = yearSpan;
		if (!ready || !span) return;
		if (year > span.max) year = span.max;
		else if (year < span.min) year = span.min;
	});

	// The list of sites inside the circle follows the circle, the year, and the layers switched on.
	$effect(() => {
		const n = near;
		const layers = active;
		const sh = shown;
		if (!n) return;
		let stale = false;
		nearQuery(layers, n.center, RADIUS, sh).then((r) => !stale && (nearItems = r));
		return () => (stale = true);
	});

	// Keep the address bar shareable.
	$effect(() => {
		const n = near;
		const p = picked;
		const y = year;
		if (!ready) return;
		const u = new URL(location.href);
		const c = county;
		const agParam = !agIndex ? null : !agOn ? 'off' : agItemId !== DEFAULT_AG ? agItemId : null;
		for (const k of [
			'near',
			'label',
			'f',
			'y',
			'ag',
			'c',
			'fl',
			'z',
			'tr',
			'td',
			'tc',
			'tp',
			'walk',
			'ws'
		])
			u.searchParams.delete(k);
		if (tradeOn && tradeIndex) {
			u.searchParams.set('tr', tradeId);
			if (tradeDir === 'exp') u.searchParams.set('td', 'e');
			if (tradeCty) u.searchParams.set('tc', tradeCty);
			if (port) u.searchParams.set('tp', port);
		}
		if (flowsOn && flowIndex) {
			u.searchParams.set('fl', flowId);
			if (zone !== null) u.searchParams.set('z', String(zone));
		}
		if (n?.zip) u.searchParams.set('near', n.zip);
		else if (n) {
			u.searchParams.set('near', `${n.center[1].toFixed(4)},${n.center[0].toFixed(4)}`);
			u.searchParams.set('label', n.label);
		}
		if (p)
			u.searchParams.set(
				'f',
				`${p.layer.id}~${p.props.id}~${p.lngLat[1].toFixed(4)}~${p.lngLat[0].toFixed(4)}`
			);
		if (walkId) {
			u.searchParams.set('walk', walkId);
			if (walkStep) u.searchParams.set('ws', String(walkStep + 1));
		}
		if (agParam) u.searchParams.set('ag', agParam);
		if (c) u.searchParams.set('c', c);
		if (yearSpan && y !== yearSpan.max) u.searchParams.set('y', String(y));
		if (u.href !== location.href) {
			try {
				replaceState(u, {});
			} catch {
				/* the router is not ready during the first paint */
			}
		}
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key !== 'Escape') return;
		if (picked) select(null);
		else if (port !== null) port = null;
		else if (zone !== null) zone = null;
		else county = null;
	}}
/>

<Seo />
<h1 class="sr-only">Map of the United States agricultural system</h1>
<p class="sr-only" aria-live="polite">{opened}</p>
<svelte:head>
	<!-- The files the first view needs start downloading alongside the page's own code. -->
	{#each ['manifest.json', 'counties.json', 'ag/index.json', `ag/${DEFAULT_AG}.json`] as f (f)}
		<link rel="preload" as="fetch" crossorigin="anonymous" href="{base}/data/{f}" />
	{/each}
	<link rel="preconnect" href="https://tiles.openfreemap.org" crossorigin="anonymous" />
</svelte:head>

<Map onready={onmap} />
<Survey
	done={settled}
	label={slow && !ready
		? 'The map is taking longer than usual. Reloading the page may help.'
		: !map
			? 'Opening the map'
			: !ready
				? 'Drawing county lines'
				: 'Plotting sites'}
/>

<!-- Left column: search, the nearby list, and the layers -->
<div
	class="pointer-events-none absolute inset-x-2 top-2 z-10 flex max-h-[52dvh] flex-col sm:inset-x-auto sm:top-4 sm:bottom-4 sm:left-4 sm:max-h-none sm:w-80"
>
	<div
		class="pointer-events-auto flex max-h-full min-h-0 flex-col rounded-card border border-line bg-surface shadow-panel"
	>
		<div class="flex gap-2 p-3">
			<div class="min-w-0 flex-1"><SearchBox {onpick} /></div>
			<button
				type="button"
				class="grid size-10 shrink-0 place-items-center rounded-lg border border-line text-ink-muted hover:text-ink sm:hidden"
				aria-expanded={sheetOpen}
				aria-controls="side-body"
				aria-label={sheetOpen ? 'Hide layers and list' : 'Show layers and list'}
				onclick={() => (sheetOpen = !sheetOpen)}
			>
				<Icon name="sheets" />
			</button>
		</div>

		{#if loadFailed}
			<p class="border-t border-line px-4 py-2.5 text-xs leading-relaxed text-accent" role="status">
				Some data could not be loaded. Reload the page to try again.
			</p>
		{/if}

		{#if near && !sheetOpen}
			<button
				type="button"
				class="flex items-center gap-2 border-t border-line px-4 py-2.5 text-left text-sm sm:hidden"
				onclick={() => (sheetOpen = true)}
			>
				<span class="min-w-0 flex-1 truncate">
					{#if nearItems}<span class="font-semibold tabular-nums">{nearItems.length}</span>
						{nearItems.length === 1 ? 'site' : 'sites'} within {RADIUS} miles of {near.label}{:else}Counting
						sites near {near.label}{/if}
				</span>
				<span class="shrink-0 text-xs text-ink-muted underline decoration-line underline-offset-4"
					>Show list</span
				>
			</button>
		{/if}

		<div
			id="side-body"
			class="min-h-0 overflow-y-auto border-t border-line {sheetOpen ? '' : 'hidden'} sm:block"
		>
			{#if near}
				<div class="border-b border-line p-4">
					<NearSummary
						label={near.label}
						radius={RADIUS}
						items={nearItems}
						{year}
						onselect={(p) => select(p)}
						onclear={clearNear}
					/>
				</div>
			{/if}

			<div class="p-4">
				<h2 class="text-xs text-ink-muted">Layers by stage</h2>
				<ol class="mt-2.5 space-y-2.5">
					{#each layersByStage as { stage, layers } (stage.id)}
						{@const has =
							layers.length > 0 ||
							(stage.id === 'production' && !!agIndex) ||
							(stage.id === 'distribution' && (!!flowIndex || !!tradeIndex))}
						<li>
							<div class="flex items-center gap-2 text-sm {has ? '' : 'text-ink-muted'}">
								<span
									class="inline-block size-2.5"
									style:background={stage.color}
									style:opacity={has ? 1 : 0.45}
								></span>
								<span>{stage.name}</span>
							</div>
							{#if !has}
								<p class="mt-1 ml-[1.125rem] text-xs leading-relaxed text-ink-faint">
									{stage.id === 'inputs'
										? 'No sites yet. Fertilizer and animal feed trade is under imports and exports by port.'
										: stage.id === 'people'
											? 'No sites yet.'
											: 'No layer yet.'}
								</p>
							{/if}
							{#if stage.id !== 'production' && agIndex}
								{@const first = agIndex.items.find((i) => i.stage === stage.id)}
								{#if first}
									<button
										type="button"
										class="mt-1 ml-4.5 block text-left text-xs text-ink-muted underline decoration-line underline-offset-4 hover:text-ink"
										onclick={() => {
											agItemId = first.id;
											agOn = true;
										}}
									>
										Show county figures for this stage
									</button>
								{/if}
							{/if}
							{#if stage.id === 'production' && agIndex}
								<div class="mt-1.5 ml-4.5">
									<label class="flex cursor-pointer items-center gap-2 text-sm">
										<input
											type="checkbox"
											class="size-3.5 rounded border-line bg-surface-2 text-accent focus:ring-1 focus:ring-accent focus:ring-offset-0"
											bind:checked={agOn}
										/>
										<span class="min-w-0 flex-1">County figures</span>
										<span class="shrink-0 text-xs text-ink-faint tabular-nums"
											>{agOn && agYear ? (agItem?.series ? agYear : `${agYear} census`) : ''}</span
										>
									</label>
									{#if agOn && agItem && !agData}
										<Loading class="mt-1.5" label="Loading {agItem.label.toLowerCase()}" />
									{/if}
									{#if agOn && agItem}
										<select
											bind:value={agItemId}
											aria-label="Figure shown by county"
											class="mt-1.5 w-full rounded-md border-line bg-surface-2 py-1.5 pr-8 pl-2 text-sm text-ink focus:border-accent focus:ring-1 focus:ring-accent"
										>
											{#each agGroups as g (g)}
												<optgroup label={g}>
													{#each agIndex.items.filter((i) => i.group === g) as i (i.id)}
														<option value={i.id}>{i.label}</option>
													{/each}
												</optgroup>
											{/each}
										</select>
										<div class="mt-2" aria-hidden="true">
											<div class="flex h-2 overflow-hidden rounded-sm">
												{#each classColors(agItem.breaks, stageOf(agItem)) as c (c)}
													<span class="flex-1" style:background={c}></span>
												{/each}
											</div>
											<div class="flex text-xs text-ink-faint tabular-nums">
												<span class="flex-1"></span>
												{#each agItem.breaks as b (b)}
													<span class="flex-1 -translate-x-1/2 text-center"
														>{isMoney(agItem) ? '$' : ''}{compact(b)}</span
													>
												{/each}
											</div>
										</div>
										<p class="mt-1 text-xs leading-relaxed text-ink-faint">
											{isMoney(agItem)
												? 'Dollars of sales'
												: agItem.unit[0].toUpperCase() + agItem.unit.slice(1)} per square mile of county
											land, in the same classes for every {agItem.series ? 'year' : 'census'}.
											{#if !agItem.series}<span
													class="inline-block size-2 rounded-[1px] align-baseline"
													style:background={WITHHELD_COLOR}
												></span>
												Withheld by USDA.{/if}
											{agItem.note ?? ''}
										</p>
									{/if}
								</div>
							{/if}
							{#if stage.id === 'distribution' && flowIndex}
								<div class="mt-1.5 ml-4.5">
									<label class="flex cursor-pointer items-center gap-2 text-sm">
										<input
											type="checkbox"
											class="size-3.5 rounded border-line bg-surface-2 text-accent focus:ring-1 focus:ring-accent focus:ring-offset-0"
											bind:checked={flowsOn}
										/>
										<span class="min-w-0 flex-1">Freight flows between regions</span>
										<span class="shrink-0 text-xs text-ink-faint tabular-nums"
											>{flowsOn ? (flowYear ?? `from ${flowIndex.years[0]}`) : ''}</span
										>
									</label>
									{#if flowsOn && flowItem && !flowData}
										<Loading class="mt-1.5" label="Loading freight estimates" />
									{/if}
									{#if flowsOn && flowItem}
										<select
											bind:value={flowId}
											aria-label="Commodity group shown as freight flows"
											class="mt-1.5 w-full rounded-md border-line bg-surface-2 py-1.5 pr-8 pl-2 text-sm text-ink focus:border-accent focus:ring-1 focus:ring-accent"
										>
											{#each flowIndex.commodities as c (c.id)}
												<option value={c.id}>{c.label}</option>
											{/each}
										</select>
										<p class="mt-1.5 text-xs leading-relaxed text-ink-faint">
											{flowItem.note}
											{zone === null
												? 'The 70 largest flows are drawn, each line fading in toward its destination. Select a region to see its shipments and receipts.'
												: 'Amber lines leave the selected region and blue lines arrive.'}
										</p>
										<p class="mt-1 text-xs leading-relaxed text-ink-faint">
											These are modeled estimates built on a shipper survey. Each leg of a trip
											inside the United States is counted, so an import is counted from the region
											where it entered the country, and freight that changes hands in a region is
											counted again when it leaves.
										</p>
										{#if flowItem.modes.length}
											<p class="mt-1 text-xs leading-relaxed text-ink-faint">
												By weight in {flowIndex.years[flowIndex.years.length - 1]}:
												{flowItem.modes
													.slice(0, 3)
													.map(([m, share]) => `${m.toLowerCase()} ${fmtShare(share)}`)
													.join(', ')}.
											</p>
										{/if}
									{/if}
								</div>
							{/if}
							{#if stage.id === 'distribution' && tradeIndex}
								<div class="mt-1.5 ml-4.5">
									<label class="flex cursor-pointer items-center gap-2 text-sm">
										<input
											type="checkbox"
											class="size-3.5 rounded border-line bg-surface-2 text-accent focus:ring-1 focus:ring-accent focus:ring-offset-0"
											bind:checked={tradeOn}
										/>
										<span class="min-w-0 flex-1">Imports and exports by port</span>
										<span class="shrink-0 text-xs text-ink-faint tabular-nums"
											>{tradeOn ? (tradeYear ?? `from ${tradeIndex.years[0]}`) : ''}</span
										>
									</label>
									{#if tradeOn && tradeItem && !tradeData}
										<Loading class="mt-1.5" label="Loading port records" />
									{/if}
									{#if tradeOn && tradeItem}
										<div
											class="mt-1.5 grid grid-cols-2 gap-1"
											role="group"
											aria-label="Direction of trade"
										>
											{#each ['imp', 'exp'] as const as d (d)}
												<button
													type="button"
													class="flex items-center justify-center gap-1.5 rounded-md border py-1.5 text-sm {tradeDir ===
													d
														? 'border-ink-faint bg-surface-2 text-ink'
														: 'border-line text-ink-muted hover:text-ink'}"
													aria-pressed={tradeDir === d}
													onclick={() => (tradeDir = d)}
												>
													<span class="inline-block size-2" style:background={DIR_COLOR[d]}></span>
													{d === 'imp' ? 'Imports' : 'Exports'}
												</button>
											{/each}
										</div>
										<select
											bind:value={tradeId}
											aria-label="Kind of goods shown by port"
											class="mt-1.5 w-full rounded-md border-line bg-surface-2 py-1.5 pr-8 pl-2 text-sm text-ink focus:border-accent focus:ring-1 focus:ring-accent"
										>
											{#each tradeIndex.goods.filter((g) => !g.group) as g (g.id)}
												<option value={g.id}>{g.label}</option>
											{/each}
											{#each tradeGroups as grp (grp)}
												<optgroup label={grp}>
													{#each tradeIndex.goods.filter((g) => g.group === grp) as g (g.id)}
														<option value={g.id}>{g.label}</option>
													{/each}
												</optgroup>
											{/each}
										</select>
										<select
											bind:value={tradeCty}
											aria-label={tradeDir === 'imp'
												? 'Country of origin'
												: 'Country of destination'}
											class="mt-1.5 w-full rounded-md border-line bg-surface-2 py-1.5 pr-8 pl-2 text-sm text-ink focus:border-accent focus:ring-1 focus:ring-accent"
										>
											<option value=""
												>{tradeDir === 'imp' ? 'From all countries' : 'To all countries'}</option
											>
											{#each tradeCountries as c (c.code)}
												<option value={c.code}>{c.name}</option>
											{/each}
										</select>
										<p class="mt-1.5 text-xs leading-relaxed text-ink-faint">
											{#if tradeYi < 0}
												The port files on this site begin in {tradeIndex.years[0]}.
											{:else if tradeCty}
												Ports that {tradeDir === 'imp'
													? 'received imports from'
													: 'sent exports to'}
												{tradeIndex.countries[tradeCty]}: {fmtUSD(tradeDrawn)} in {tradeYear}. The
												map leaves out a port that stayed under ${tradeIndex.pairMin} million with this
												country in every year. Lines join the country to its {ARC_LIMIT.country} largest
												ports.
											{:else}
												{fmtUSD(tradeDrawn)} of {dirWord(tradeDir)} in {tradeYear} at the ports drawn.
											{/if}
											Circle area follows dollar value, on one scale for every year. Select a port for
											its countries and goods. Dollar amounts are not adjusted for inflation. Imports
											are counted at the port where the goods were unloaded, and exports at the port where
											they left the country.
										</p>
										{#if arcBox && !port}
											<button
												type="button"
												class="mt-1 text-xs text-ink-muted underline decoration-line underline-offset-2 hover:text-ink"
												onclick={fitArcs}>Zoom out to the lines</button
											>
										{/if}
										<p class="mt-1 text-xs leading-relaxed text-ink-faint">{tradeItem.note}</p>
										{#if tradeTop.length}
											<details class="mt-1.5 text-xs">
												<summary class="cursor-pointer text-ink-muted hover:text-ink"
													>Largest ports as a list</summary
												>
												<ol class="mt-1.5 space-y-1">
													{#each tradeTop as r (r.code)}
														<li>
															<button
																type="button"
																class="flex w-full items-baseline gap-2 text-left hover:text-accent {port ===
																r.code
																	? 'font-semibold text-ink'
																	: 'text-ink-muted'}"
																onclick={() => {
																	select(null);
																	port = r.code;
																}}
															>
																<span class="min-w-0 flex-1 truncate">{r.name}</span>
																<span class="shrink-0 tabular-nums">{fmtUSD(r.v)}</span>
															</button>
														</li>
													{/each}
												</ol>
											</details>
										{/if}
										{#if tradeIndex.notice}
											<p class="mt-1 text-xs leading-relaxed text-accent">{tradeIndex.notice}</p>
										{/if}
									{/if}
								</div>
							{/if}
							{#each layers as l (l.id)}
								{@const on = isAvailable(l, manifest)}
								<label
									class="mt-1.5 ml-4.5 flex items-start gap-2 text-sm {on
										? 'cursor-pointer text-ink'
										: 'text-ink-faint'}"
								>
									<input
										type="checkbox"
										class="mt-[0.2em] size-3.5 shrink-0 rounded border-line bg-surface-2 text-accent focus:ring-1 focus:ring-accent focus:ring-offset-0 disabled:opacity-40"
										checked={on && visible[l.id]}
										disabled={!on}
										onchange={() => toggle(l.id)}
									/>
									<span class="min-w-0 flex-1">{l.label}</span>
									<span class="mt-0.5 shrink-0 text-xs text-ink-faint tabular-nums"
										>{on
											? l.time
												? (shown[l.id] ?? `from ${layerYears[l.id]?.[0] ?? ''}`)
												: (l.vintage ?? '')
											: 'awaiting data'}</span
									>
								</label>
								{#if on && partial[l.id]}
									<p class="mt-0.5 ml-10 text-xs leading-relaxed text-ink-faint">
										{markNote(partial[l.id])}
									</p>
								{/if}
							{/each}
						</li>
					{/each}
				</ol>

				<p class="mt-4 text-xs text-ink-muted">
					<a
						class="underline decoration-line underline-offset-4 hover:text-ink"
						href="{base}/coverage/">What each layer covers, by state</a
					>
				</p>

				<h2 class="mt-5 text-xs text-ink-muted">Base map</h2>
				<label class="mt-2 flex cursor-pointer items-start gap-2 text-sm">
					<input
						type="checkbox"
						class="mt-0.5 size-3.5 rounded border-line bg-surface-2 text-accent focus:ring-1 focus:ring-accent focus:ring-offset-0"
						bind:checked={aerial}
					/>
					<span>
						Aerial photographs
						<span class="block text-xs leading-relaxed text-ink-faint"
							>Shown when the map is zoomed in close. Photo dates vary and can be older than the
							records.</span
						>
					</span>
				</label>
			</div>
		</div>
	</div>
</div>

<!-- Bottom stack on phones; on wider screens the two pieces take their own corners -->
<div
	class="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex flex-col justify-end gap-2 sm:contents"
>
	{#if picked || (port && tradeItem && tradeData && tradeIndex && tradeYear) || (zone !== null && flowItem && flowData && flowIndex && zones && flowYear) || (county && agItem && agData && counties)}
		<div
			class="pointer-events-none flex max-h-[46dvh] sm:absolute sm:top-4 sm:right-4 sm:z-10 sm:max-h-[calc(100%-13rem)]"
		>
			{#if picked}
				<FacilityPanel
					{picked}
					{link}
					onclose={() => select(null)}
					onaerial={viewFromAbove}
					onyear={(y) => (year = y)}
					onoperator={showOperator}
					operatorShown={!!operatorKey}
				/>
			{:else if port && tradeItem && tradeData && tradeIndex && tradeYear}
				<PortPanel
					{port}
					goods={tradeItem}
					data={tradeData}
					index={tradeIndex}
					year={tradeYear}
					country={tradeCty || null}
					dir={tradeDir}
					lines={!!arcBox}
					onfit={fitArcs}
					onclose={() => (port = null)}
					oncountry={(c, d) => {
						// a second press on the same country returns to all countries
						const same = tradeCty === c && tradeDir === d;
						tradeDir = d;
						tradeCty = same ? '' : c;
					}}
					ongoods={(id) => (tradeId = id)}
				/>
			{:else if zone !== null && flowItem && flowData && flowIndex && zones && flowYear}
				<RegionPanel
					{zone}
					commodity={flowItem}
					data={flowData}
					index={flowIndex}
					{zones}
					year={flowYear}
					onclose={() => (zone = null)}
					onzone={(z) => (zone = z)}
				/>
			{:else if county && agItem && agData && counties}
				<CountyPanel
					fips={county}
					item={agItem}
					data={agData}
					{counties}
					year={agYear}
					onclose={() => (county = null)}
					onyear={(y) => (year = y)}
				/>
			{/if}
		</div>
	{/if}
	{#if walk}
		<div
			class="pointer-events-none sm:absolute sm:right-28 sm:bottom-4 sm:left-[22rem] sm:z-10 sm:max-w-[31rem]"
		>
			<WalkCard
				{walk}
				step={walkStep}
				compact={!!(picked || port || zone !== null || county)}
				ongo={goWalk}
				onend={endWalk}
			/>
		</div>
	{:else if tracks.length}
		<div
			class="pointer-events-auto sm:absolute sm:right-28 sm:bottom-4 sm:left-[22rem] sm:z-10 sm:max-w-[31rem]"
		>
			<TimeBar bind:year {tracks} notes={tracks.map((t) => t.note)} />
		</div>
	{/if}
</div>

{#if showStart}
	<StartCard {onpick} onwalk={startWalk} onskip={() => (showStart = false)} />
{/if}
