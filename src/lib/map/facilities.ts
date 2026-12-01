import type { Map as MLMap } from 'maplibre-gl';
import { fadeLayer } from './fade';
import { base } from '$app/paths';
import { STAGE_BY_ID, type StageId } from '$lib/config/stages';
import { dataJSON, type Manifest } from '$lib/data/fetch';
import { circleBounds, miles, type LngLat } from '$lib/geo';

/**
 * Every facility layer on the map. A layer draws from one source layer inside a PMTiles file and is
 * colored by its stage. Layers with `time` hold one point per site per year and follow the year bar.
 */
export interface FacilityLayer {
	id: string;
	tileset: string;
	sourceLayer: string;
	stage: StageId;
	label: string;
	singular: string;
	/** id of the entry in data/sources.json */
	source: string;
	time?: { field: 'year' };
	/** shown beside layers that hold a single date */
	vintage?: string;
	/** layers that start switched off */
	defaultOn?: boolean;
	/** the tiles carry only a few fields; the detail panel reads the full record from the cell files */
	slimTiles?: boolean;
	/** the nearby list counts sites by this field in place of naming each one */
	breakdown?: string;
	/** smaller, lighter points for layers with very many sites */
	dense?: boolean;
	/** small points at the national view for layers with thousands of sites; they grow as the map zooms in */
	compact?: boolean;
	/** drawn as open rings sized by the number of events, to set records of events apart from sites */
	ring?: boolean;
	/**
	 * The rows of the detail panel, for layers that need nothing else: a label, the property it
	 * reads, and 'n' for a count or '$' for dollars. These layers come from lists with no
	 * coordinates, so each record also says what its point marks in the property `at`.
	 */
	fields?: [label: string, prop: string, format?: 'n' | '$'][];
}

export const FACILITY_LAYERS: FacilityLayer[] = [
	{
		id: 'hatcheries',
		tileset: 'hatcheries',
		sourceLayer: 'hatcheries',
		stage: 'inputs',
		label: 'Chicken, turkey, and duck hatcheries',
		singular: 'Hatchery',
		source: 'npip-directory',
		vintage: '2026',
		slimTiles: true,
		fields: [
			['Birds', 'birds'],
			['Hatching egg capacity', 'capacity', 'n'],
			['ZIP code', 'zip'],
			['Plan number', 'npip']
		]
	},
	{
		id: 'permits',
		tileset: 'permits',
		sourceLayer: 'permits',
		stage: 'production',
		label: 'Animal feeding operations on state records',
		singular: 'Animal feeding operation',
		source: 'state-animal-permits',
		vintage: 'IA, MI, MO, NC',
		slimTiles: true,
		compact: true
	},
	{
		id: 'foodhubs',
		tileset: 'localfood',
		sourceLayer: 'foodhubs',
		stage: 'aggregation',
		label: 'Food hubs',
		singular: 'Food hub',
		source: 'usda-local-food',
		vintage: 'self-listed',
		slimTiles: true
	},
	{
		id: 'markets',
		tileset: 'usdamarkets',
		sourceLayer: 'markets',
		stage: 'aggregation',
		label: 'Livestock markets approved by USDA',
		singular: 'Livestock market',
		source: 'aphis-livestock-markets',
		vintage: '2026',
		slimTiles: true,
		compact: true,
		fields: [
			['Handles', 'handles'],
			['Address', 'street'],
			['Approved', 'approved'],
			['Market number', 'id']
		]
	},
	{
		id: 'poultrydealers',
		tileset: 'usdamarkets',
		sourceLayer: 'poultrydealers',
		stage: 'aggregation',
		label: 'Live poultry dealers',
		singular: 'Live poultry dealer',
		source: 'ams-packers-stockyards',
		vintage: '2026',
		slimTiles: true,
		fields: [
			['Also operates as', 'dba'],
			['ZIP code', 'zip'],
			['List date', 'asof']
		]
	},
	{
		id: 'milkstations',
		tileset: 'fdashippers',
		sourceLayer: 'milkstations',
		stage: 'aggregation',
		label: 'Milk receiving and transfer stations',
		singular: 'Milk station',
		source: 'fda-ims-list',
		vintage: '2026',
		slimTiles: true,
		fields: [
			['Kind', 'kind'],
			['Plant code', 'code'],
			['List date', 'asof']
		]
	},
	{
		id: 'shellstock',
		tileset: 'fdashippers',
		sourceLayer: 'shellstock',
		stage: 'aggregation',
		label: 'Shellfish shippers',
		singular: 'Shellfish shipper',
		source: 'fda-icssl',
		vintage: '2026',
		slimTiles: true,
		compact: true,
		fields: [
			['Certified for', 'activities'],
			['Certificate', 'cert'],
			['Certificate expires', 'expires'],
			['List date', 'asof']
		]
	},
	{
		id: 'fsis',
		tileset: 'fsis',
		sourceLayer: 'fsis',
		stage: 'transformation',
		label: 'Meat, poultry, and egg plants',
		singular: 'Meat, poultry, or egg plant',
		source: 'fsis-mpi',
		vintage: '2026',
		slimTiles: true,
		compact: true
	},
	{
		id: 'milkplants',
		tileset: 'fdashippers',
		sourceLayer: 'milkplants',
		stage: 'transformation',
		label: 'Milk plants',
		singular: 'Milk plant',
		source: 'fda-ims-list',
		vintage: '2026',
		slimTiles: true,
		fields: [
			['Products', 'products'],
			['Plant code', 'code'],
			['List date', 'asof']
		]
	},
	{
		id: 'packers',
		tileset: 'usdamarkets',
		sourceLayer: 'packers',
		stage: 'transformation',
		label: 'Bonded meat packers',
		singular: 'Bonded meat packer',
		source: 'ams-packers-stockyards',
		vintage: '2026',
		slimTiles: true,
		defaultOn: false,
		fields: [
			['Also operates as', 'dba'],
			['Bond', 'bond', '$'],
			['ZIP code', 'zip'],
			['List date', 'asof']
		]
	},
	{
		id: 'shuckers',
		tileset: 'fdashippers',
		sourceLayer: 'shuckers',
		stage: 'transformation',
		label: 'Shellfish shucking and packing plants',
		singular: 'Shellfish plant',
		source: 'fda-icssl',
		vintage: '2026',
		slimTiles: true,
		fields: [
			['Certified for', 'activities'],
			['Certificate', 'cert'],
			['Certificate expires', 'expires'],
			['List date', 'asof']
		]
	},
	{
		id: 'fsisinactive',
		tileset: 'fsis',
		sourceLayer: 'fsisinactive',
		stage: 'transformation',
		label: 'Plants that went inactive, by year',
		singular: 'Plant that went inactive',
		source: 'fsis-mpi',
		time: { field: 'year' },
		defaultOn: false,
		slimTiles: true
	},
	{
		id: 'recalls',
		tileset: 'recalls',
		sourceLayer: 'recalls',
		stage: 'transformation',
		label: 'FDA food recalls, by firm',
		singular: 'Firm with an FDA food recall',
		source: 'fda-food-enforcement',
		time: { field: 'year' },
		defaultOn: false,
		slimTiles: true,
		ring: true
	},
	{
		id: 'ethanol',
		tileset: 'fuel',
		sourceLayer: 'ethanol',
		stage: 'byproducts',
		label: 'Ethanol plants',
		singular: 'Ethanol plant',
		source: 'eia-ethanol-capacity',
		time: { field: 'year' }
	},
	{
		id: 'biodiesel',
		tileset: 'fuel',
		sourceLayer: 'biodiesel',
		stage: 'byproducts',
		label: 'Biodiesel plants',
		singular: 'Biodiesel plant',
		source: 'eia-fuel-plants-2021',
		vintage: '2021'
	},
	{
		id: 'farmgas',
		tileset: 'farmgas',
		sourceLayer: 'farmgas',
		stage: 'byproducts',
		label: 'Farm gas projects',
		singular: 'Farm gas project',
		source: 'anl-rng-database',
		vintage: '2024',
		slimTiles: true,
		fields: [
			['Status', 'status'],
			['Farm type', 'farm'],
			['Animals feeding the digester', 'animals', 'n'],
			['Digester', 'digester'],
			['Gas production began', 'began'],
			['Status date', 'asof']
		]
	},
	{
		id: 'reshippers',
		tileset: 'fdashippers',
		sourceLayer: 'reshippers',
		stage: 'distribution',
		label: 'Shellfish reshippers',
		singular: 'Shellfish reshipper',
		source: 'fda-icssl',
		vintage: '2026',
		slimTiles: true,
		fields: [
			['Certified for', 'activities'],
			['Certificate', 'cert'],
			['Certificate expires', 'expires'],
			['List date', 'asof']
		]
	},
	{
		id: 'farmersmarkets',
		tileset: 'localfood',
		sourceLayer: 'farmersmarkets',
		stage: 'enduse',
		label: 'Farmers markets',
		singular: 'Farmers market',
		source: 'usda-local-food',
		vintage: 'self-listed',
		defaultOn: false,
		slimTiles: true
	},
	{
		id: 'farmdirect',
		tileset: 'localfood',
		sourceLayer: 'farmdirect',
		stage: 'enduse',
		label: 'Farms selling direct or hosting visitors',
		singular: 'Farm selling direct or hosting visitors',
		source: 'usda-local-food',
		vintage: 'self-listed',
		defaultOn: false,
		slimTiles: true,
		breakdown: 'type',
		dense: true
	},
	{
		id: 'snap',
		tileset: 'snap',
		sourceLayer: 'snap',
		stage: 'enduse',
		label: 'SNAP-authorized food retailers',
		singular: 'SNAP-authorized retailer',
		source: 'usda-snap-retailers',
		vintage: '2026',
		defaultOn: false,
		slimTiles: true,
		breakdown: 'type',
		dense: true
	}
];

export const LAYER_BY_ID = Object.fromEntries(FACILITY_LAYERS.map((l) => [l.id, l]));

export type Props = Record<string, string | number | undefined>;
export interface Picked {
	layer: FacilityLayer;
	props: Props;
	lngLat: LngLat;
}
export interface NearItem extends Picked {
	dist: number;
}

export const isAvailable = (layer: FacilityLayer, manifest: Manifest | null) =>
	!!manifest?.tilesets[layer.tileset]?.layers.includes(layer.sourceLayer);

const mapLayerId = (id: string) => `fac-${id}`;

export function addFacilityLayer(map: MLMap, layer: FacilityLayer, visible = true) {
	const src = `tiles-${layer.tileset}`;
	if (!map.getSource(src)) {
		map.addSource(src, {
			type: 'vector',
			url: `pmtiles://${location.origin}${base}/tiles/${layer.tileset}.pmtiles`
		});
	}
	const id = mapLayerId(layer.id);
	if (map.getLayer(id)) return;
	// Large grocery stores draw larger than other retailers in the dense retail layer.
	const big = (small: number, large: number) => [
		'match',
		['get', 'type'],
		['Supermarket', 'Super Store'],
		large,
		small
	];
	// Slaughter plants draw a little larger than plants that only process, in the compact plant layer.
	const plant = (small: number, large: number) => ['match', ['get', 'slaughter'], 1, large, small];
	if (layer.ring) {
		const color = STAGE_BY_ID[layer.stage].color;
		const grow = (k: number) => ['+', k, ['*', k * 0.35, ['min', ['-', ['get', 'events'], 1], 6]]];
		map.addLayer({
			id,
			type: 'circle',
			source: src,
			'source-layer': layer.sourceLayer,
			layout: { visibility: visible ? 'visible' : 'none' },
			paint: {
				'circle-color': color,
				// the most serious class of recall is filled more strongly
				'circle-opacity': ['match', ['get', 'cls'], 1, 0.45, 2, 0.18, 0.05],
				'circle-radius': [
					'interpolate',
					['linear'],
					['zoom'],
					3,
					grow(2.4),
					7,
					grow(4.5),
					11,
					grow(8)
				] as never,
				'circle-stroke-color': color,
				'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 3, 0.8, 8, 1.6]
			}
		});
	} else
		map.addLayer({
			id,
			type: 'circle',
			source: src,
			'source-layer': layer.sourceLayer,
			layout: { visibility: visible ? 'visible' : 'none' },
			paint: {
				'circle-color': STAGE_BY_ID[layer.stage].color,
				'circle-radius': layer.dense
					? ([
							'interpolate',
							['linear'],
							['zoom'],
							3,
							big(0.8, 1.2),
							8,
							big(1.8, 2.8),
							12,
							big(3.5, 5.5),
							15,
							big(6, 8)
						] as never)
					: layer.compact
						? ([
								'interpolate',
								['linear'],
								['zoom'],
								3,
								plant(1.1, 1.7),
								6,
								plant(2.4, 3.2),
								10,
								plant(6, 7),
								14,
								9
							] as never)
						: ['interpolate', ['linear'], ['zoom'], 3, 2.2, 6, 4, 10, 7, 14, 9],
				'circle-opacity': layer.dense ? 0.8 : layer.compact ? 0.85 : 0.92,
				// dark edge over the basemap, white edge once aerial photos take over
				'circle-stroke-color': [
					'interpolate',
					['linear'],
					['zoom'],
					11.5,
					'#0b0f14',
					13,
					'#ffffff'
				],
				'circle-stroke-width': layer.dense
					? ['interpolate', ['linear'], ['zoom'], 3, 0, 9, 0.4, 13, 1.5]
					: layer.compact
						? ['interpolate', ['linear'], ['zoom'], 3, 0, 6, 0.6, 10, 1.2, 13, 2]
						: ['interpolate', ['linear'], ['zoom'], 3, 0.5, 8, 1.2, 13, 2]
			}
		});
	map.on('mouseenter', id, () => (map.getCanvas().style.cursor = 'pointer'));
	map.on('mouseleave', id, () => (map.getCanvas().style.cursor = ''));
}

export function setFacilityLayerVisible(map: MLMap, id: string, visible: boolean) {
	fadeLayer(map, mapLayerId(id), visible);
	// the outline or hatch that marks the states a partial layer covers (coverage.ts)
	if (map.getLayer(`cov-${id}`)) fadeLayer(map, `cov-${id}`, visible);
}

/** The year a yearly layer shows for a chosen year: the latest one it has that is not later. */
export function shownYear(years: number[] | undefined, year: number): number | null {
	let best: number | null = null;
	for (const y of years ?? []) if (y <= year && (best === null || y > best)) best = y;
	return best;
}

/** Point each yearly layer at the year it shows. A layer with no year to show draws nothing. */
export function setYears(map: MLMap, shown: Record<string, number | null>) {
	for (const l of FACILITY_LAYERS) {
		if (l.time && map.getLayer(mapLayerId(l.id)))
			map.setFilter(mapLayerId(l.id), ['==', ['get', l.time.field], shown[l.id] ?? -1]);
	}
}

/** Rings around a set of sites, used to show every plant listed under one operator. */
export function setHighlights(map: MLMap, points: LngLat[]) {
	const data = {
		type: 'FeatureCollection' as const,
		features: points.map((c) => ({
			type: 'Feature' as const,
			properties: {},
			geometry: { type: 'Point' as const, coordinates: c }
		}))
	};
	const src = map.getSource('highlights') as { setData: (d: unknown) => void } | undefined;
	if (src) return src.setData(data);
	map.addSource('highlights', { type: 'geojson', data });
	map.addLayer({
		id: 'highlight-rings',
		type: 'circle',
		source: 'highlights',
		paint: {
			'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 5.5, 10, 11, 14, 14],
			'circle-color': 'rgba(0,0,0,0)',
			'circle-stroke-color': '#fbbf24',
			'circle-stroke-width': 1.5
		}
	});
}

export function pickFacility(map: MLMap, point: { x: number; y: number }): Picked | null {
	const ids = FACILITY_LAYERS.map((l) => mapLayerId(l.id)).filter((id) => map.getLayer(id));
	if (!ids.length) return null;
	const hits = map.queryRenderedFeatures(
		[
			[point.x - 6, point.y - 6],
			[point.x + 6, point.y + 6]
		],
		{ layers: ids }
	);
	const f = hits[0];
	if (!f) return null;
	const layer = FACILITY_LAYERS.find((l) => mapLayerId(l.id) === f.layer.id)!;
	const g = f.geometry as { type: 'Point'; coordinates: number[] };
	return { layer, props: f.properties as Props, lngLat: [g.coordinates[0], g.coordinates[1]] };
}

/** A ring around the selected facility. */
export function setSelected(map: MLMap, lngLat: LngLat | null) {
	const data = {
		type: 'FeatureCollection' as const,
		features: lngLat
			? [
					{
						type: 'Feature' as const,
						properties: {},
						geometry: { type: 'Point' as const, coordinates: lngLat }
					}
				]
			: []
	};
	const src = map.getSource('selected') as { setData: (d: unknown) => void } | undefined;
	if (src) return src.setData(data);
	map.addSource('selected', { type: 'geojson', data });
	map.addLayer({
		id: 'selected-ring',
		type: 'circle',
		source: 'selected',
		paint: {
			'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 7, 10, 13, 14, 16],
			'circle-color': 'rgba(0,0,0,0)',
			'circle-stroke-color': '#ffffff',
			'circle-stroke-width': 2
		}
	});
}

// ---- Lookups that do not depend on what the map has loaded: one-degree cell files ----

type CellRow = [lon: number, lat: number, props: Props];
interface CellIndex {
	count: number;
	cells: string[];
}

async function cellRows(layerId: string, key: string): Promise<CellRow[]> {
	const index = await dataJSON<CellIndex>(`cells/${layerId}/index.json`);
	if (!index?.cells.includes(key)) return [];
	return (await dataJSON<CellRow[]>(`cells/${layerId}/${key}.json`)) ?? [];
}

/** Every site of the given layers within a radius, nearest first. Yearly layers are cut to the year each shows. */
export async function nearQuery(
	layers: FacilityLayer[],
	center: LngLat,
	radiusMi: number,
	shown: Record<string, number | null>
): Promise<NearItem[]> {
	const [[w, s], [e, n]] = circleBounds(center, radiusMi);
	const out: NearItem[] = [];
	await Promise.all(
		layers.map(async (layer) => {
			const jobs: Promise<CellRow[]>[] = [];
			for (let lat = Math.floor(s); lat <= Math.floor(n); lat++)
				for (let lon = Math.floor(w); lon <= Math.floor(e); lon++)
					jobs.push(cellRows(layer.id, `${lat}_${lon}`));
			for (const rows of await Promise.all(jobs)) {
				for (const [lon, lat, props] of rows) {
					if (layer.time && props[layer.time.field] !== shown[layer.id]) continue;
					const dist = miles(center, [lon, lat]);
					if (dist <= radiusMi) out.push({ layer, props, lngLat: [lon, lat], dist });
				}
			}
		})
	);
	return out.sort((a, b) => a.dist - b.dist);
}

/** Find one facility by id, given roughly where it is. Used by shared links and plant-number search. */
export async function findFacility(
	layer: FacilityLayer,
	id: string,
	near: LngLat
): Promise<Picked | null> {
	const rows = await cellRows(layer.id, `${Math.floor(near[1])}_${Math.floor(near[0])}`);
	const r = rows.find((row) => String(row[2].id) === id);
	return r ? { layer, props: r[2], lngLat: [r[0], r[1]] } : null;
}

/** All years on record at one site of a yearly layer, oldest first. */
export async function siteHistory(picked: Picked): Promise<Props[]> {
	if (!picked.layer.time) return [];
	const rows = await cellRows(
		picked.layer.id,
		`${Math.floor(picked.lngLat[1])}_${Math.floor(picked.lngLat[0])}`
	);
	const field = picked.layer.time.field;
	return rows
		.filter((r) => miles(picked.lngLat, [r[0], r[1]]) < 0.05 && r[2].name === picked.props.name)
		.map((r) => r[2])
		.sort((a, b) => Number(a[field]) - Number(b[field]));
}
