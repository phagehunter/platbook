import type { Map as MLMap } from 'maplibre-gl';
import { base } from '$app/paths';

/** County and state outlines from static/tiles/boundaries.pmtiles, drawn under the data layers. */
export function addBoundaries(map: MLMap) {
	if (map.getSource('boundaries')) return;
	map.addSource('boundaries', {
		type: 'vector',
		url: `pmtiles://${location.origin}${base}/tiles/boundaries.pmtiles`
	});
	map.addLayer({
		id: 'county-lines',
		type: 'line',
		source: 'boundaries',
		'source-layer': 'counties',
		minzoom: 4.5,
		paint: {
			'line-color': '#3a4757',
			'line-width': ['interpolate', ['linear'], ['zoom'], 4.5, 0.2, 8, 0.8],
			'line-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0.3, 7, 0.9]
		}
	});
	map.addLayer({
		id: 'state-lines',
		type: 'line',
		source: 'boundaries',
		'source-layer': 'states',
		paint: {
			'line-color': '#5b6b7e',
			'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 8, 1.4]
		}
	});
}
