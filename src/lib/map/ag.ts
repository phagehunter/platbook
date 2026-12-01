import type { Map as MLMap } from 'maplibre-gl';
import { dipLayer, fadeLayer } from './fade';
import { dataJSON } from '$lib/data/fetch';
import { STAGE_BY_ID, type StageId } from '$lib/config/stages';

/**
 * County totals from the Census of Agriculture, drawn as a shaded county layer.
 * Shading is by density (per square mile of county land) in fixed classes that are the same for
 * every census year, so a county's color can be compared across years.
 */
export interface AgItem {
	id: string;
	label: string;
	group: string;
	/** what is counted: head, acres, stores, jobs */
	unit: string;
	/**
	 * Set for items that do not come from the Census of Agriculture, such as stores or jobs by
	 * county. They have no farm counts, and they name their own source and what a year means.
	 */
	series?: { source: string; publisher: string; kind: string; when: string };
	row: string;
	years: number[];
	breaks: number[];
	counties: number;
	withheld: Record<string, number>;
	/** a caution about how this item is counted */
	note?: string;
	/** Set for an item made by adding other items together. It has no count of farms. */
	parts?: string[];
	/** The stage an item belongs to when it is not about farms. Its counties are shaded in that stage's color. */
	stage?: StageId;
}
export interface AgIndex {
	years: number[];
	items: AgItem[];
}
export type AgValue = number | 'D' | null;
export interface AgData {
	years: number[];
	v: Record<string, AgValue[]>;
	ops: Record<string, AgValue[]>;
}
/** fips -> [name, state, land square miles] */
export type Counties = Record<string, [string, string, number]>;

/** The item the map opens on: dollar sales of all farm products, which every farming county has. */
export const DEFAULT_AG = 'farm_sales';
/** Dollar items are written with a dollar sign. Every other item is a plain count. */
export const isMoney = (item: Pick<AgItem, 'unit'>) => item.unit === 'dollars';

export const loadAgIndex = () => dataJSON<AgIndex>('ag/index.json');
export const loadAgItem = (id: string) => dataJSON<AgData>(`ag/${id}.json`);
export const loadCounties = () => dataJSON<Counties>('counties.json');

/** Low to high, for farm figures. The brightest step stays below the point color of the production stage. */
const RAMP = ['#1c2b0b', '#2b4410', '#3d6116', '#52801c', '#6ba322', '#8fca33'];
export const WITHHELD_COLOR = '#333d4b';

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
/** Six steps from near the canvas color up to just under a stage's point color. */
function rampFor(stage: StageId): string[] {
	const to = STAGE_BY_ID[stage].color;
	const from = [11, 15, 20];
	const rgb = [1, 3, 5].map((i) => parseInt(to.slice(i, i + 2), 16));
	return [0.2, 0.32, 0.45, 0.58, 0.72, 0.86].map(
		(t) => '#' + rgb.map((c, k) => hex(from[k] + (c - from[k]) * t)).join('')
	);
}
const RAMPS: Partial<Record<StageId, string[]>> = { production: RAMP };
export const stageOf = (item: Pick<AgItem, 'stage'>): StageId => item.stage ?? 'production';

export function classColors(breaks: number[], stage: StageId = 'production'): string[] {
	const ramp = (RAMPS[stage] ??= rampFor(stage));
	const n = breaks.length + 1;
	return Array.from(
		{ length: n },
		(_, i) => ramp[n === 1 ? ramp.length - 1 : Math.round((i * (ramp.length - 1)) / (n - 1))]
	);
}

/** The census year a layer shows for a chosen year: the latest census on or before it. */
export function censusYear(item: AgItem, year: number): number | null {
	const past = item.years.filter((y) => y <= year);
	if (past.length) return past[past.length - 1];
	// a list with a single date shows that date whatever year the bar is on
	return item.series && item.years.length === 1 ? item.years[0] : null;
}

const classOf = (density: number, breaks: number[]) => {
	let c = 0;
	while (c < breaks.length && density >= breaks[c]) c++;
	return c;
};

export function addAgLayer(map: MLMap) {
	if (map.getLayer('ag-fill')) return;
	// Under the aerial photographs and the base map labels, over the base map's land and roads.
	const before = map.getLayer('aerial') ? 'aerial' : undefined;
	map.addLayer(
		{
			id: 'ag-fill',
			type: 'fill',
			source: 'boundaries',
			'source-layer': 'counties',
			layout: { visibility: 'none' },
			paint: {
				'fill-color': 'rgba(0,0,0,0)',
				'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.92, 9, 0.8, 12, 0.3]
			}
		},
		before
	);
	map.addLayer({
		id: 'ag-selected',
		type: 'line',
		source: 'boundaries',
		'source-layer': 'counties',
		filter: ['==', ['get', 'geoid'], ''],
		paint: { 'line-color': '#ffffff', 'line-width': 2 }
	});
}

export function setAgVisible(map: MLMap, on: boolean) {
	fadeLayer(map, 'ag-fill', on);
}

export function setAgSelected(map: MLMap, fips: string | null) {
	if (map.getLayer('ag-selected'))
		map.setFilter('ag-selected', ['==', ['get', 'geoid'], fips ?? '']);
}

const painted = new WeakMap<MLMap, string>();
const latest = new WeakMap<MLMap, () => void>();
/**
 * Color the counties for an item and year, once per change. A new year repaints at once, so the
 * year bar can play without the map going dark between years. A new item fades out and back in,
 * since its colors mean something else.
 */
export function showAg(
	map: MLMap,
	item: AgItem,
	data: AgData,
	year: number | null,
	counties: Counties
) {
	const key = `${item.id}:${year}`;
	const before = painted.get(map);
	if (before === key) return;
	painted.set(map, key);
	const sameItem = before?.slice(0, before.lastIndexOf(':')) === item.id;
	// a fade that is still under way paints whatever was asked for last
	const paint = () => paintAg(map, item, data, year, counties);
	latest.set(map, paint);
	if (before === undefined || sameItem) paint();
	else dipLayer(map, 'ag-fill', () => latest.get(map)?.());
}

/** Color every county for one item and census year. */
function paintAg(map: MLMap, item: AgItem, data: AgData, year: number | null, counties: Counties) {
	if (!map.getLayer('ag-fill')) return;
	const yi = year === null ? -1 : data.years.indexOf(year);
	const colors = classColors(item.breaks, stageOf(item));
	const groups: string[][] = colors.map(() => []);
	const withheld: string[] = [];
	if (yi >= 0) {
		for (const fips in data.v) {
			const v = data.v[fips][yi];
			if (v === 'D') withheld.push(fips);
			else if (typeof v === 'number' && v > 0) {
				const area = counties[fips]?.[2];
				if (area) groups[classOf(v / area, item.breaks)].push(fips);
			}
		}
	}
	const expr: unknown[] = ['match', ['get', 'geoid']];
	groups.forEach((ids, i) => ids.length && expr.push(ids, colors[i]));
	if (withheld.length) expr.push(withheld, WITHHELD_COLOR);
	expr.push('rgba(0,0,0,0)');
	map.setPaintProperty(
		'ag-fill',
		'fill-color',
		expr.length > 3 ? (expr as never) : 'rgba(0,0,0,0)'
	);
}

export function pickCounty(map: MLMap, point: { x: number; y: number }): string | null {
	if (!map.getLayer('ag-fill') || map.getLayoutProperty('ag-fill', 'visibility') === 'none')
		return null;
	const f = map.queryRenderedFeatures([point.x, point.y], { layers: ['ag-fill'] })[0];
	return f ? String(f.properties.geoid) : null;
}

/** Whole numbers from 100 up, one decimal below that, and two significant digits below 1. */
export const fmtNumber = (n: number) =>
	n > 0 && n < 1
		? String(Number(n.toPrecision(2)))
		: (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString('en-US');

/** Legend rows, low to high: "under 5", "5 to 20", ..., "200 or more". */
export function legendRows(item: AgItem): { color: string; label: string }[] {
	const c = classColors(item.breaks, stageOf(item));
	const b = item.breaks.map(fmtNumber);
	return c.map((color, i) => ({
		color,
		label:
			i === 0 ? `under ${b[0]}` : i === b.length ? `${b[i - 1]} or more` : `${b[i - 1]} to ${b[i]}`
	}));
}
