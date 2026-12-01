import type { Map as MLMap } from 'maplibre-gl';
import { circle, type LngLat } from '$lib/geo';

/** Draws the radius ring and dims everything outside it. Pass null to clear. */
export function setNear(map: MLMap, center: LngLat | null, radiusMi = 50) {
	const ring = center ? circle(center, radiusMi) : null;
	const world = [
		[-180, -85],
		[180, -85],
		[180, 85],
		[-180, 85],
		[-180, -85]
	];
	const mask = {
		type: 'FeatureCollection',
		features: ring
			? [
					{
						type: 'Feature',
						properties: {},
						geometry: { type: 'Polygon', coordinates: [world, ring] }
					}
				]
			: []
	};
	const line = {
		type: 'FeatureCollection',
		features: ring
			? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ring } }]
			: []
	};

	const m = map.getSource('near-mask') as { setData: (d: unknown) => void } | undefined;
	if (m) {
		m.setData(mask);
		(map.getSource('near-ring') as unknown as { setData: (d: unknown) => void }).setData(line);
		return;
	}
	map.addSource('near-mask', { type: 'geojson', data: mask as never });
	map.addSource('near-ring', { type: 'geojson', data: line as never });
	map.addLayer({
		id: 'near-mask',
		type: 'fill',
		source: 'near-mask',
		paint: { 'fill-color': '#05070a', 'fill-opacity': 0.55 }
	});
	map.addLayer({
		id: 'near-ring',
		type: 'line',
		source: 'near-ring',
		paint: {
			'line-color': '#f2efe9',
			'line-width': 1.25,
			'line-dasharray': [3, 2],
			'line-opacity': 0.85
		}
	});
}
