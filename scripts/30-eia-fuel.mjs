// EIA ethanol and biodiesel plant shapefiles -> one GeoJSON of fuel plants (stage: byproducts).
import { readdirSync } from 'node:fs';
import path from 'node:path';
import * as shapefile from 'shapefile';
import { RAW, writeGeoJSON, requireRaw } from './lib.mjs';

const SETS = [
	{ dir: 'Ethanol_Plants_US_EIA', kind: 'ethanol', capField: 'Capacity', periodField: 'Data_Perio' },
	{ dir: 'Biodiesel_Plants_US_EIA', kind: 'biodiesel', capField: 'Cap_Mmgal', periodField: 'Period' }
];

const features = [];
for (const s of SETS) {
	const dir = requireRaw(path.join('eia', s.dir), 'The download addresses are in data/sources.json.');
	const shp = readdirSync(dir).find((f) => f.endsWith('.shp'));
	const src = await shapefile.open(path.join(dir, shp), path.join(dir, shp.replace(/shp$/, 'dbf')), { encoding: 'utf8' });
	let n = 0;
	for (;;) {
		const r = await src.read();
		if (r.done) break;
		const p = r.value.properties;
		const lon = Number(p.Longitude), lat = Number(p.Latitude);
		if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
		features.push({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [+lon.toFixed(5), +lat.toFixed(5)] },
			properties: {
				id: `eia-${s.kind}-${p.OBJECTID}`,
				kind: s.kind,
				name: p.Site_Name,
				company: p.Company,
				capacity_mgy: Number(p[s.capField]) || null,
				state: p.State,
				padd: p.PADD,
				asof: String(p[s.periodField] ?? '').replace(/^As of /i, '').replace('Jan.', 'January')
			}
		});
		n++;
	}
	console.log(`  ${s.kind}: ${n} plants`);
}
// Both kinds together: the 2021 coordinates are the reference used by 31-eia-ethanol-history.py.
writeGeoJSON('fuel_plants', features);
writeGeoJSON('biodiesel_plants', features.filter((f) => f.properties.kind === 'biodiesel'));
