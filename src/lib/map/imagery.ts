import type { Map as MLMap } from 'maplibre-gl';

/**
 * Aerial photographs from the USGS National Map imagery service, which in the lower 48 states is
 * built from USDA's National Agriculture Imagery Program. Public domain, no key. The layer sits under
 * the place labels and fades in between zoom 11.5 and 13, so no imagery is requested at wider views.
 */
const TILES =
	'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}';

export function addImagery(map: MLMap) {
	if (map.getSource('aerial')) return;
	map.addSource('aerial', {
		type: 'raster',
		tiles: [TILES],
		tileSize: 256,
		maxzoom: 16,
		attribution: 'Aerial photos: USDA NAIP via USGS The National Map'
	});
	// Above every line and fill of the base map, below the labels that follow them.
	const layers = map.getStyle().layers;
	let lastShape = -1;
	layers.forEach((l, i) => {
		if (l.type !== 'symbol') lastShape = i;
	});
	const firstLabel = layers[lastShape + 1]?.id;
	map.addLayer(
		{
			id: 'aerial',
			type: 'raster',
			source: 'aerial',
			minzoom: 11,
			paint: {
				'raster-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 13, 1],
				'raster-fade-duration': 150
			}
		},
		firstLabel
	);
}

export function setImageryVisible(map: MLMap, visible: boolean) {
	if (map.getLayer('aerial'))
		map.setLayoutProperty('aerial', 'visibility', visible ? 'visible' : 'none');
}

export const AERIAL_ZOOM = 15.2;
