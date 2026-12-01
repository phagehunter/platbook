// Census 2024 cartographic boundary files -> GeoJSON (counties and states, 1:5m and 1:20m).
//
// Connecticut is the exception. From 2022 the Census Bureau draws nine planning regions there in
// place of the eight counties, but the Census of Agriculture (through 2022) still reports the eight
// counties. The county files therefore take Connecticut from the 2021 boundary file, the last one
// that draws the eight counties, so the farm figures have shapes to land on.
import path from 'node:path';
import * as shapefile from 'shapefile';
import { RAW, writeGeoJSON, requireRaw } from './lib.mjs';

const SETS = [
	['cb_2024_us_county_5m', 'counties_5m'],
	['cb_2024_us_county_20m', 'counties_20m'],
	['cb_2024_us_state_5m', 'states_5m'],
	['cb_2024_us_state_20m', 'states_20m']
];

// Keep the map light: only the 50 states + DC, and only the fields the site uses.
const EXCLUDE_STATEFP = new Set(['60', '66', '69', '72', '78']);
const FORMER_COUNTIES = { statefp: '09', from: { counties_5m: 'cb_2021_us_county_5m', counties_20m: 'cb_2021_us_county_20m' } };

async function readCounties(file, keep) {
	const shp = requireRaw(path.join('census', file, `${file}.shp`), 'The download addresses are in data/sources.json.');
	const source = await shapefile.open(shp, shp.replace(/\.shp$/, '.dbf'), { encoding: 'utf8' });
	const out = [];
	for (let r = await source.read(); !r.done; r = await source.read()) if (keep(r.value.properties)) out.push(r.value);
	return out;
}

for (const [file, name] of SETS) {
	const shp = requireRaw(path.join('census', file, `${file}.shp`), 'The download addresses are in data/sources.json.');
	const dbf = shp.replace(/\.shp$/, '.dbf');
	const source = await shapefile.open(shp, dbf, { encoding: 'utf8' });
	const features = [];
	for (;;) {
		const r = await source.read();
		if (r.done) break;
		const p = r.value.properties;
		if (EXCLUDE_STATEFP.has(p.STATEFP)) continue;
		const isCounty = 'COUNTYFP' in p;
		if (isCounty && p.STATEFP === FORMER_COUNTIES.statefp) continue;
		r.value.properties = isCounty
			? { geoid: p.GEOID, name: p.NAME, namelsad: p.NAMELSAD, state: p.STUSPS, statefp: p.STATEFP, aland: p.ALAND }
			: { geoid: p.GEOID, name: p.NAME, stusps: p.STUSPS, statefp: p.STATEFP, aland: p.ALAND };
		features.push(r.value);
	}
	const former = FORMER_COUNTIES.from[name];
	if (former) {
		const old = await readCounties(former, (p) => p.STATEFP === FORMER_COUNTIES.statefp);
		for (const f of old) {
			const p = f.properties;
			f.properties = { geoid: p.GEOID, name: p.NAME, namelsad: p.NAMELSAD, state: p.STUSPS, statefp: p.STATEFP, aland: p.ALAND, former: 1 };
			features.push(f);
		}
		features.sort((a, b) => (a.properties.geoid < b.properties.geoid ? -1 : 1));
		console.log(`  ${name}: Connecticut drawn as ${old.length} former counties (2021 file)`);
	}
	writeGeoJSON(name, features);
}
