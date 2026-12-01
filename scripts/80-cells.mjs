// Facility GeoJSON -> one-degree cell files the site reads for "within 50 miles" lists, shared
// links to a facility, and site histories. A lookup fetches only the few cells it touches.
//   static/data/cells/<layer>/index.json        { count, cells: ["42_-94", ...] }
//   static/data/cells/<layer>/<lat>_<lon>.json   [[lon, lat, { ...properties }], ...]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { GEOJSON, ROOT, ensureDir } from './lib.mjs';

const LAYERS = {
	ethanol: 'ethanol_by_year.geojson',
	biodiesel: 'biodiesel_plants.geojson',
	fsis: 'fsis_establishments.geojson',
	permits: 'animal_permits.geojson',
	snap: 'snap_retailers.geojson',
	recalls: 'fda_recalls.geojson',
	fsisinactive: 'fsis_inactive.geojson',
	farmdirect: 'farm_direct.geojson',
	farmersmarkets: 'farmers_markets.geojson',
	foodhubs: 'food_hubs.geojson',
	hatcheries: 'hatcheries.geojson',
	markets: 'livestock_markets.geojson',
	poultrydealers: 'poultry_dealers.geojson',
	milkstations: 'milk_stations.geojson',
	shellstock: 'shellstock_shippers.geojson',
	milkplants: 'milk_plants.geojson',
	packers: 'bonded_packers.geojson',
	shuckers: 'shellfish_packers.geojson',
	farmgas: 'farm_gas.geojson',
	reshippers: 'shellfish_reshippers.geojson'
};

for (const [layer, file] of Object.entries(LAYERS)) {
	const src = path.join(GEOJSON, file);
	if (!existsSync(src)) {
		console.log(`  skip ${layer}: ${file} not built yet`);
		continue;
	}
	const cells = {};
	const features = JSON.parse(readFileSync(src, 'utf8')).features;
	for (const f of features) {
		const [lon, lat] = f.geometry.coordinates;
		const props = Object.fromEntries(
			Object.entries(f.properties).filter(([, v]) => v !== null && v !== undefined && v !== '')
		);
		(cells[`${Math.floor(lat)}_${Math.floor(lon)}`] ??= []).push([lon, lat, props]);
	}
	const dir = path.join(ROOT, 'static/data/cells', layer);
	ensureDir(dir);
	for (const [key, rows] of Object.entries(cells))
		writeFileSync(path.join(dir, `${key}.json`), JSON.stringify(rows));
	writeFileSync(
		path.join(dir, 'index.json'),
		JSON.stringify({ count: features.length, cells: Object.keys(cells).sort() })
	);
	console.log(`  ${layer}: ${features.length} points in ${Object.keys(cells).length} cells`);
}
