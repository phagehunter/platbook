import type { Map as MLMap } from 'maplibre-gl';

/**
 * Layers come and go with a short fade in place of a switch. The opacity a layer was given when
 * it was added is kept and restored, so zoom-dependent opacity still works after a fade.
 */
const MS = 420;
const PROPS: Record<string, string[]> = {
	fill: ['fill-opacity'],
	line: ['line-opacity'],
	circle: ['circle-opacity', 'circle-stroke-opacity'],
	raster: ['raster-opacity']
};
interface Rec {
	on: boolean;
	props: string[];
	orig: Record<string, unknown>;
	timer?: ReturnType<typeof setTimeout>;
}
const seen = new WeakMap<MLMap, Map<string, Rec>>();
const still = () =>
	typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function record(map: MLMap, id: string): Rec | null {
	const layer = map.getLayer(id);
	if (!layer) return null;
	let recs = seen.get(map);
	if (!recs) seen.set(map, (recs = new Map()));
	let rec = recs.get(id);
	if (!rec) {
		const props = PROPS[layer.type] ?? [];
		rec = {
			on: map.getLayoutProperty(id, 'visibility') !== 'none',
			props,
			orig: Object.fromEntries(props.map((p) => [p, map.getPaintProperty(id, p as never) ?? 1]))
		};
		recs.set(id, rec);
	}
	return rec;
}

const paint = (map: MLMap, id: string, prop: string, value: unknown) =>
	map.setPaintProperty(id, prop as never, value as never);

function to(map: MLMap, id: string, rec: Rec, ms: number, show: boolean) {
	for (const p of rec.props) {
		paint(map, id, `${p}-transition`, { duration: ms, delay: 0 });
		paint(map, id, p, show ? rec.orig[p] : 0);
	}
}

/** Show or hide a layer. Calling it again with the same answer does nothing. */
export function fadeLayer(map: MLMap, id: string, on: boolean) {
	const rec = record(map, id);
	if (!rec || rec.on === on) return;
	rec.on = on;
	clearTimeout(rec.timer);
	if (still() || !rec.props.length) {
		to(map, id, rec, 0, true);
		map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
		return;
	}
	if (on) {
		to(map, id, rec, 0, false);
		map.setLayoutProperty(id, 'visibility', 'visible');
		// two frames, so the map has drawn the layer at zero before it starts toward its own opacity
		requestAnimationFrame(() =>
			requestAnimationFrame(() => rec.on && map.getLayer(id) && to(map, id, rec, MS, true))
		);
	} else {
		to(map, id, rec, MS, false);
		rec.timer = setTimeout(() => {
			if (rec.on || !map.getLayer(id)) return;
			map.setLayoutProperty(id, 'visibility', 'none');
			to(map, id, rec, 0, true);
		}, MS + 40);
	}
}

/**
 * Change what a visible layer shows without a jump: fade it out, make the change, fade it back.
 * A second call during the fade replaces the change that was waiting.
 */
const waiting = new WeakMap<Rec, () => void>();
export function dipLayer(map: MLMap, id: string, change: () => void) {
	const rec = record(map, id);
	if (!rec || !rec.on || still() || !rec.props.length) return change();
	const pending = waiting.has(rec);
	waiting.set(rec, change);
	if (pending) return;
	to(map, id, rec, 180, false);
	setTimeout(() => {
		const run = waiting.get(rec);
		waiting.delete(rec);
		if (!map.getLayer(id)) return;
		run?.();
		if (rec.on) to(map, id, rec, 320, true);
	}, 200);
}
