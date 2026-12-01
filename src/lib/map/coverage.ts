import type { Map as MLMap } from 'maplibre-gl';
import { STAGE_BY_ID } from '$lib/config/stages';
import { isState, type Coverage, type LayerCoverage } from '$lib/config/coverage';
import { LAYER_BY_ID } from './facilities';

/**
 * Marks for layers whose source covers only some states. Where a source covers a few states, those
 * states are outlined in the color of the layer's stage. Where it misses a few, the missing states
 * are hatched. The marks show while the layer is switched on (setFacilityLayerVisible moves both).
 */
const markId = (id: string) => `cov-${id}`;
const HATCH = 'coverage-hatch';

/** 'outline' when the covered states are the smaller group, 'hatch' when the missing ones are. */
export const markKind = (c: LayerCoverage): 'outline' | 'hatch' | null =>
	!c.covered ? null : c.covered.filter(isState).length <= 25 ? 'outline' : 'hatch';

/** The line shown under a partial layer in the layer list. */
export function markNote(c: LayerCoverage): string {
	const n = c.covered?.filter(isState).length ?? 0;
	const kind = markKind(c);
	if (kind === 'outline') return `Records from ${n} of 50 states, which are outlined on the map.`;
	if (kind === 'hatch')
		return `Records from ${n} of 50 states. The other ${50 - n} are hatched on the map.`;
	return '';
}

function addHatch(map: MLMap) {
	if (map.hasImage(HATCH)) return;
	const size = 10;
	const data = new Uint8ClampedArray(size * size * 4);
	for (let y = 0; y < size; y++) {
		const x = size - 1 - y; // one diagonal stroke per tile
		data.set([231, 229, 228, 110], (y * size + x) * 4);
	}
	map.addImage(HATCH, { width: size, height: size, data });
}

export function addCoverageMarks(map: MLMap, coverage: Coverage, visible: Record<string, boolean>) {
	if (!map.getSource('boundaries')) return;
	const first = map.getStyle().layers.find((l) => l.id.startsWith('fac-'))?.id;
	for (const c of coverage.layers) {
		const kind = markKind(c);
		const layer = LAYER_BY_ID[c.id];
		if (!kind || !layer || map.getLayer(markId(c.id)) || !map.getLayer(`fac-${c.id}`)) continue;
		const inside = ['in', ['get', 'stusps'], ['literal', c.covered]];
		const layout = { visibility: visible[c.id] ? 'visible' : 'none' } as const;
		if (kind === 'outline')
			map.addLayer(
				{
					id: markId(c.id),
					type: 'line',
					source: 'boundaries',
					'source-layer': 'states',
					filter: inside as never,
					layout,
					paint: {
						'line-color': STAGE_BY_ID[layer.stage].color,
						'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1.4, 8, 2.6],
						'line-opacity': 0.9
					}
				},
				first
			);
		else {
			addHatch(map);
			map.addLayer(
				{
					id: markId(c.id),
					type: 'fill',
					source: 'boundaries',
					'source-layer': 'states',
					filter: ['!', inside] as never,
					layout,
					paint: { 'fill-pattern': HATCH }
				},
				first
			);
		}
	}
}
