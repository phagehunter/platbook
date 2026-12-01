import type { Map as MLMap } from 'maplibre-gl';
import { fadeLayer } from './fade';
import { base } from '$app/paths';
import { dataJSON } from '$lib/data/fetch';

/**
 * Freight flows between the 132 regions of the Freight Analysis Framework (FAF5).
 * All amounts are thousand tons a year, summed over every mode of transport.
 */
export interface FlowCommodity {
	id: string;
	label: string;
	note: string;
	/** national totals per year: all movements, and the part that stays inside one region */
	total: number[];
	within: number[];
	/** share of tonnage by mode in the latest year, largest first */
	modes: [string, number][];
}
export interface FlowIndex {
	years: number[];
	commodities: FlowCommodity[];
	/** world regions used for imports and exports */
	world: Record<string, string>;
}
/** [origin, destination, tons per year...] */
export type OD = [number, number, ...number[]];
export interface FlowData {
	years: number[];
	od: OD[];
	within: Record<string, number[]>;
	out: Record<string, number[]>;
	in: Record<string, number[]>;
	/** [region of entry or exit, world region, tons per year...] */
	imp: OD[];
	exp: OD[];
}
/** region code -> [name, lon, lat] */
export type Zones = Record<string, [string, number, number]>;

export const loadFlowIndex = () => dataJSON<FlowIndex>('flows/index.json');
export const loadFlowData = (id: string) => dataJSON<FlowData>(`flows/${id}.json`);
export const loadZones = () => dataJSON<Zones>('flows/zones.json');

const OUT_COLOR = '#fbbf24';
const IN_COLOR = '#60a5fa';

type Line = { o: number; d: number; t: number };

/** A curved line from one region to another, bowed to one side so opposite directions stay apart. */
function arc(a: [number, number], b: [number, number]): [number, number][] {
	const dx = b[0] - a[0];
	const dy = b[1] - a[1];
	const cx = (a[0] + b[0]) / 2 - dy * 0.18;
	const cy = (a[1] + b[1]) / 2 + dx * 0.18;
	const pts: [number, number][] = [];
	for (let i = 0; i <= 24; i++) {
		const t = i / 24;
		const u = 1 - t;
		pts.push([
			u * u * a[0] + 2 * u * t * cx + t * t * b[0],
			u * u * a[1] + 2 * u * t * cy + t * t * b[1]
		]);
	}
	return pts;
}

function collection(lines: Line[], zones: Zones, max: number) {
	return {
		type: 'FeatureCollection' as const,
		features: lines
			.filter((l) => zones[l.o] && zones[l.d])
			.map((l) => ({
				type: 'Feature' as const,
				properties: { w: 0.6 + 6.5 * Math.sqrt(l.t / max) },
				geometry: {
					type: 'LineString' as const,
					coordinates: arc([zones[l.o][1], zones[l.o][2]], [zones[l.d][1], zones[l.d][2]])
				}
			}))
	};
}

export function addFlowLayers(map: MLMap) {
	if (map.getSource('faf')) return;
	map.addSource('faf', {
		type: 'vector',
		url: `pmtiles://${location.origin}${base}/tiles/faf.pmtiles`
	});
	const hidden = { visibility: 'none' as const };
	map.addLayer({
		id: 'faf-fill',
		type: 'fill',
		source: 'faf',
		'source-layer': 'zones',
		layout: hidden,
		paint: { 'fill-color': IN_COLOR, 'fill-opacity': 0.03 }
	});
	map.addLayer({
		id: 'faf-selected',
		type: 'fill',
		source: 'faf',
		'source-layer': 'zones',
		layout: hidden,
		filter: ['==', ['get', 'zone'], -1],
		paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.14 }
	});
	map.addLayer({
		id: 'faf-line',
		type: 'line',
		source: 'faf',
		'source-layer': 'zones',
		layout: hidden,
		paint: { 'line-color': '#7f93ab', 'line-width': 0.8, 'line-opacity': 0.7 }
	});
	for (const [id, color] of [
		['flow-in', IN_COLOR],
		['flow-out', OUT_COLOR]
	] as const) {
		map.addSource(id, {
			type: 'geojson',
			lineMetrics: true,
			data: { type: 'FeatureCollection', features: [] }
		});
		map.addLayer({
			id,
			type: 'line',
			source: id,
			layout: { ...hidden, 'line-cap': 'round' },
			paint: {
				'line-width': ['get', 'w'],
				'line-opacity': 0.8,
				// faint where the freight leaves, solid where it arrives
				'line-gradient': [
					'interpolate',
					['linear'],
					['line-progress'],
					0,
					`${color}14`,
					0.6,
					`${color}99`,
					1,
					color
				]
			}
		});
	}
}

const FLOW_LAYERS = ['faf-fill', 'faf-selected', 'faf-line', 'flow-in', 'flow-out'];
export function setFlowsVisible(map: MLMap, on: boolean) {
	for (const id of FLOW_LAYERS) fadeLayer(map, id, on);
}

/** The largest flows nationally, or with a region chosen, the largest into and out of it. */
export function topFlows(data: FlowData, yi: number, zone: number | null) {
	const col = 2 + yi;
	if (zone === null) {
		const all = data.od
			.map((r) => ({ o: r[0], d: r[1], t: r[col] as number }))
			.filter((l) => l.t > 0)
			.sort((a, b) => b.t - a.t)
			.slice(0, 70);
		return { inbound: all, outbound: [] as Line[] };
	}
	const pick = (side: 0 | 1) =>
		data.od
			.filter((r) => r[side] === zone)
			.map((r) => ({ o: r[0], d: r[1], t: r[col] as number }))
			.filter((l) => l.t > 0)
			.sort((a, b) => b.t - a.t);
	return { outbound: pick(0), inbound: pick(1) };
}

export function drawFlows(
	map: MLMap,
	data: FlowData,
	zones: Zones,
	yi: number,
	zone: number | null
) {
	const { inbound, outbound } = topFlows(data, yi, zone);
	const shownIn = inbound.slice(0, zone === null ? 70 : 20);
	const shownOut = outbound.slice(0, 20);
	const max = Math.max(1, ...shownIn.map((l) => l.t), ...shownOut.map((l) => l.t));
	const set = (id: string, lines: Line[]) =>
		(map.getSource(id) as { setData: (d: unknown) => void } | undefined)?.setData(
			collection(lines, zones, max)
		);
	set('flow-in', shownIn);
	set('flow-out', shownOut);
	if (map.getLayer('faf-selected'))
		map.setFilter('faf-selected', ['==', ['get', 'zone'], zone ?? -1]);
}

export function pickZone(map: MLMap, point: { x: number; y: number }): number | null {
	if (!map.getLayer('faf-fill') || map.getLayoutProperty('faf-fill', 'visibility') === 'none')
		return null;
	const f = map.queryRenderedFeatures([point.x, point.y], { layers: ['faf-fill'] })[0];
	return f ? Number(f.properties.zone) : null;
}

/** A share as a whole percent, or to one decimal where rounding would wrongly give 100%. */
export function fmtShare(s: number): string {
	const r = Math.round(s * 100);
	return r === 100 && s < 1 ? `${(Math.floor(s * 1000) / 10).toFixed(1)}%` : `${r}%`;
}

/** "1.2 million tons", "850,000 tons" from an amount in thousand tons. */
export function fmtTons(k: number): string {
	if (k >= 1e6) return `${(k / 1e6).toFixed(2)} billion tons`;
	if (k >= 1000) return `${(k / 1000).toFixed(k >= 100000 ? 0 : 1)} million tons`;
	return `${Math.round(k * 1000).toLocaleString('en-US', { maximumSignificantDigits: 3 })} tons`;
}
