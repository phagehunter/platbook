import type { Map as MLMap } from 'maplibre-gl';
import { fadeLayer } from './fade';
import { dataJSON } from '$lib/data/fetch';

/**
 * Imports and exports of farm and food goods by customs port, from the Census Bureau's port files.
 * All amounts are millions of dollars a year, in dollars of that year.
 */
export interface TradeGoods {
	id: string;
	label: string;
	group: string;
	note: string;
	/** the Harmonized System chapters or headings in this group */
	hs: string[];
	/** national totals per year */
	imp: number[];
	exp: number[];
}
export interface TradeIndex {
	years: number[];
	goods: TradeGoods[];
	/** port code -> [name, lon, lat, how it was placed: 0 border point, 1 city or town center, 2 by hand] */
	ports: Record<string, [string, number, number, number]>;
	countries: Record<string, string>;
	/** a port-country pair is listed when it reaches this many million dollars in some year */
	pairMin: number;
	/** country code -> [lon, lat] of a point inside the country, for lines; absent for a few small territories */
	points?: Record<string, [number, number]>;
	/** set when the figures were read from files that had not finished downloading */
	notice?: string;
}
/** [port, country, millions per year...] */
export type Pair = [string, string, ...number[]];
export interface TradeSide {
	p: Record<string, number[]>;
	c: Record<string, number[]>;
	pc: Pair[];
	ves: Record<string, number[]>;
	air: Record<string, number[]>;
	/** value at codes that are not a place on the map */
	off: number[];
}
export interface TradeData {
	years: number[];
	imp: TradeSide;
	exp: TradeSide;
}
export type Dir = 'imp' | 'exp';
export type PortGoods = Record<Dir, Record<string, number[]>>;

export const loadTradeIndex = () => dataJSON<TradeIndex>('trade/index.json');
export const loadTrade = (id: string) => dataJSON<TradeData>(`trade/${id}.json`);
export const loadPortGoods = (port: string) => dataJSON<PortGoods>(`trade/ports/${port}.json`);

export const DIR_COLOR: Record<Dir, string> = { imp: '#60a5fa', exp: '#fbbf24' };

/** Each port's value for one year, for all countries or for one. */
export function portValues(
	data: TradeData,
	dir: Dir,
	yi: number,
	country: string | null
): Map<string, number> {
	const out = new Map<string, number>();
	if (country) {
		for (const r of data[dir].pc) if (r[1] === country) out.set(r[0], r[2 + yi] as number);
	} else {
		for (const [p, v] of Object.entries(data[dir].p)) out.set(p, v[yi]);
	}
	return out;
}

/** The largest single-port value in any year, so circle sizes can be compared from year to year. */
function peak(data: TradeData, dir: Dir, country: string | null): number {
	let m = 0;
	if (country) {
		for (const r of data[dir].pc)
			if (r[1] === country) for (let i = 2; i < r.length; i++) m = Math.max(m, r[i] as number);
	} else {
		for (const v of Object.values(data[dir].p)) for (const x of v) m = Math.max(m, x);
	}
	return m;
}

export function addTradeLayers(map: MLMap) {
	if (map.getSource('trade-ports')) return;
	map.addSource('trade-ports', {
		type: 'geojson',
		data: { type: 'FeatureCollection', features: [] }
	});
	// lines between ports and countries sit under the port circles
	map.addSource('trade-arcs', {
		type: 'geojson',
		lineMetrics: true,
		data: { type: 'FeatureCollection', features: [] }
	});
	map.addLayer({
		id: 'trade-arcs',
		type: 'line',
		source: 'trade-arcs',
		layout: { visibility: 'none', 'line-cap': 'round' },
		paint: { 'line-width': ['get', 'w'], 'line-opacity': 0.85, 'line-gradient': arcGradient('imp') }
	});
	const grow = (k: number) => ['*', ['get', 'r'], k];
	map.addLayer({
		id: 'trade-ports',
		type: 'circle',
		source: 'trade-ports',
		layout: { visibility: 'none', 'circle-sort-key': ['-', 0, ['get', 'r']] },
		paint: {
			// area follows value; the whole set grows a little as the map zooms in
			'circle-radius': [
				'interpolate',
				['linear'],
				['zoom'],
				3,
				grow(1),
				7,
				grow(1.7),
				11,
				grow(2.4)
			] as never,
			'circle-color': ['get', 'color'],
			'circle-opacity': 0.3,
			'circle-stroke-color': ['get', 'color'],
			'circle-stroke-width': 1.4,
			'circle-stroke-opacity': 0.95
		}
	});
	map.on('mouseenter', 'trade-ports', () => (map.getCanvas().style.cursor = 'pointer'));
	map.on('mouseleave', 'trade-ports', () => (map.getCanvas().style.cursor = ''));
}

export function setTradeVisible(map: MLMap, on: boolean) {
	for (const id of ['trade-arcs', 'trade-ports']) fadeLayer(map, id, on);
}

/** Circle radius in pixels at the national view for a value, against the largest value in view. */
export const portRadius = (v: number, max: number) => 2.5 + 27 * Math.sqrt(v / max);

export function drawPorts(
	map: MLMap,
	index: TradeIndex,
	data: TradeData,
	dir: Dir,
	yi: number,
	country: string | null
) {
	const max = peak(data, dir, country) || 1;
	const features = [];
	for (const [code, v] of portValues(data, dir, yi, country)) {
		const p = index.ports[code];
		if (!p || !(v > 0)) continue;
		features.push({
			type: 'Feature' as const,
			properties: { code, v, r: portRadius(v, max), color: DIR_COLOR[dir] },
			geometry: { type: 'Point' as const, coordinates: [p[1], p[2]] }
		});
	}
	(map.getSource('trade-ports') as { setData: (d: unknown) => void } | undefined)?.setData({
		type: 'FeatureCollection',
		features
	});
}

/** Faint where the goods start, solid where they arrive. */
const arcGradient = (dir: Dir) =>
	[
		'interpolate',
		['linear'],
		['line-progress'],
		0,
		`${DIR_COLOR[dir]}1f`,
		0.6,
		`${DIR_COLOR[dir]}99`,
		1,
		DIR_COLOR[dir]
	] as never;

const RAD = Math.PI / 180;
/**
 * The shortest path over the globe from a to b, as points. Longitudes run on from the first point
 * without jumping at the date line, so a line from California to Japan heads west across the Pacific.
 */
function greatCircle(a: [number, number], b: [number, number], n = 48): [number, number][] {
	const toXYZ = ([lon, lat]: [number, number]) => [
		Math.cos(lat * RAD) * Math.cos(lon * RAD),
		Math.cos(lat * RAD) * Math.sin(lon * RAD),
		Math.sin(lat * RAD)
	];
	const p = toXYZ(a);
	const q = toXYZ(b);
	const angle = Math.acos(Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
	const out: [number, number][] = [];
	let last = a[0];
	for (let i = 0; i <= n; i++) {
		const t = i / n;
		const k1 = angle < 1e-6 ? 1 - t : Math.sin((1 - t) * angle) / Math.sin(angle);
		const k2 = angle < 1e-6 ? t : Math.sin(t * angle) / Math.sin(angle);
		const x = k1 * p[0] + k2 * q[0];
		const y = k1 * p[1] + k2 * q[1];
		const z = k1 * p[2] + k2 * q[2];
		let lon = Math.atan2(y, x) / RAD;
		while (lon - last > 180) lon -= 360;
		while (lon - last < -180) lon += 360;
		last = lon;
		out.push([lon, Math.atan2(z, Math.hypot(x, y)) / RAD]);
	}
	return out;
}

/** How many lines are drawn at most: a port's largest partners, or a country's largest ports. */
export const ARC_LIMIT = { port: 12, country: 20 };

/**
 * Lines for the port in view, or for the country chosen when no port is open. Returns the box
 * that holds them, so the map can zoom out to it, or null when there is nothing to draw.
 */
export function drawArcs(
	map: MLMap,
	index: TradeIndex,
	data: TradeData,
	dir: Dir,
	yi: number,
	port: string | null,
	country: string | null
): [[number, number], [number, number]] | null {
	const points = index.points ?? {};
	let ends: { port: string; country: string; v: number }[] = [];
	if (port) {
		ends = partners(data, dir, port, yi)
			.slice(0, ARC_LIMIT.port)
			.map((r) => ({ port, country: r.code, v: r.v }));
	} else if (country) {
		ends = data[dir].pc
			.filter((r) => r[1] === country && (r[2 + yi] as number) > 0)
			.map((r) => ({ port: r[0], country, v: r[2 + yi] as number }))
			.sort((a, b) => b.v - a.v)
			.slice(0, ARC_LIMIT.country);
	}
	ends = ends.filter((e) => index.ports[e.port] && points[e.country]);
	const max = Math.max(1e-9, ...ends.map((e) => e.v));
	let w = Infinity;
	let s = Infinity;
	let e2 = -Infinity;
	let n = -Infinity;
	const features = ends.map((e) => {
		const at = index.ports[e.port];
		// built from the port outward so every line stays in the same copy of the world as its port
		const line = greatCircle([at[1], at[2]], points[e.country]);
		for (const [x, y] of line) {
			w = Math.min(w, x);
			e2 = Math.max(e2, x);
			s = Math.min(s, y);
			n = Math.max(n, y);
		}
		return {
			type: 'Feature' as const,
			properties: { w: 0.8 + 4.5 * Math.sqrt(e.v / max) },
			// the gradient runs along the line, so imports are drawn from the country to the port
			geometry: { type: 'LineString' as const, coordinates: dir === 'imp' ? line.reverse() : line }
		};
	});
	(map.getSource('trade-arcs') as { setData: (d: unknown) => void } | undefined)?.setData({
		type: 'FeatureCollection',
		features
	});
	if (map.getLayer('trade-arcs'))
		map.setPaintProperty('trade-arcs', 'line-gradient', arcGradient(dir));
	return features.length
		? [
				[w, s],
				[e2, n]
			]
		: null;
}

/** The port under the pointer. Where circles overlap, the smallest one wins. */
export function pickPort(map: MLMap, point: { x: number; y: number }): string | null {
	if (!map.getLayer('trade-ports') || map.getLayoutProperty('trade-ports', 'visibility') === 'none')
		return null;
	const hits = map.queryRenderedFeatures(
		[
			[point.x - 3, point.y - 3],
			[point.x + 3, point.y + 3]
		],
		{ layers: ['trade-ports'] }
	);
	if (!hits.length) return null;
	hits.sort((a, b) => Number(a.properties.r) - Number(b.properties.r));
	return String(hits[0].properties.code);
}

/** One port's partner countries for a year, largest first. Pairs under the listing floor are absent. */
export function partners(data: TradeData, dir: Dir, port: string, yi: number) {
	return data[dir].pc
		.filter((r) => r[0] === port && (r[2 + yi] as number) > 0)
		.map((r) => ({ code: r[1], v: r[2 + yi] as number }))
		.sort((a, b) => b.v - a.v);
}

/** Countries for one goods group and year, largest first. */
export function countriesByValue(data: TradeData, dir: Dir, yi: number) {
	return Object.entries(data[dir].c)
		.map(([code, v]) => ({ code, v: v[yi] }))
		.filter((c) => c.v > 0)
		.sort((a, b) => b.v - a.v);
}

/** "$1.24 billion", "$340 million", "$85,000" from an amount in millions of dollars. */
export function fmtUSD(m: number): string {
	if (m >= 1000) return `$${(m / 1000).toFixed(m >= 100000 ? 0 : m >= 10000 ? 1 : 2)} billion`;
	if (m >= 1) return `$${m.toFixed(m >= 100 ? 0 : 1)} million`;
	return `$${Math.round(m * 1e6).toLocaleString('en-US', { maximumSignificantDigits: 2 })}`;
}
