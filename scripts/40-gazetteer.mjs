// Census 2024 gazetteer files -> small static lookup files for the search box.
//   static/data/zip/<2 digits>.json    { "588": [lat, lon], ... }   keyed by the last 3 digits
//   static/data/places/<letter>.json   [[name, st, lat, lon, kind, pop], ...]  kind: 0 place, 1 county
//   static/data/states.json            [[name, usps, west, south, east, north], ...]
// The browser fetches one small file per lookup, so searches never leave the site.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { RAW, ROOT, GEOJSON, ensureDir, requireRaw } from './lib.mjs';

const OUT = path.join(ROOT, 'static/data');
const SKIP_STATES = new Set(['PR', 'VI', 'GU', 'AS', 'MP']);

function readTSV(file) {
	const lines = readFileSync(file, 'utf8').split('\n').filter((l) => l.trim());
	const header = lines.shift().split('\t').map((h) => h.trim());
	return lines.map((l) => {
		const c = l.split('\t').map((x) => x.trim());
		return Object.fromEntries(header.map((h, i) => [h, c[i]]));
	});
}
const r4 = (n) => Math.round(Number(n) * 1e4) / 1e4;

// ---- ZIP code tabulation areas
const zcta = readTSV(requireRaw('census-gazetteer/2024_Gaz_zcta_national.txt'));
const zipShards = {};
let zipCount = 0;
for (const z of zcta) {
	const zip = z.GEOID;
	const p3 = zip.slice(0, 3);
	if (['006', '007', '008', '009', '969'].includes(p3)) continue; // territories
	(zipShards[zip.slice(0, 2)] ??= {})[zip.slice(2)] = [r4(z.INTPTLAT), r4(z.INTPTLONG)];
	zipCount++;
}
ensureDir(path.join(OUT, 'zip'));
for (const [k, v] of Object.entries(zipShards)) writeFileSync(path.join(OUT, 'zip', `${k}.json`), JSON.stringify(v));
console.log(`  ZIP areas: ${zipCount} in ${Object.keys(zipShards).length} files`);

// ---- Places and counties
const pop = new Map();
const popFile = path.join(RAW, 'census-gazetteer/sub-est2024.csv');
if (existsSync(popFile)) {
	const lines = readFileSync(popFile, 'latin1').split('\n');
	const h = lines.shift().split(',');
	const iS = h.indexOf('SUMLEV'), iSt = h.indexOf('STATE'), iP = h.indexOf('PLACE'), iPop = h.indexOf('POPESTIMATE2024');
	for (const l of lines) {
		const c = l.split(',');
		if (c[iS] === '162') pop.set(c[iSt] + c[iP], Number(c[iPop]) || 0);
	}
}
const stripLSAD = (name) => name.replace(/(\s+(\([a-z ]+\)|[a-z]+|CDP))+$/, '').trim();
const shardKey = (name) => {
	const c = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')[0];
	return c && /[a-z]/.test(c) ? c : '0';
};
// The Census internal point for San Francisco falls offshore because the city includes the Farallon Islands.
const POINT_FIXES = { '0667000': [37.7749, -122.4194] };
const shards = {};
let placeCount = 0, countyCount = 0;
for (const p of readTSV(requireRaw('census-gazetteer/2024_Gaz_place_national.txt'))) {
	if (SKIP_STATES.has(p.USPS)) continue;
	const name = stripLSAD(p.NAME);
	// Unincorporated places have no population estimate; land area keeps larger ones ahead of smaller.
	const rank = pop.get(p.GEOID) ?? Math.round(Number(p.ALAND_SQMI) * 20);
	const [lat, lon] = POINT_FIXES[p.GEOID] ?? [r4(p.INTPTLAT), r4(p.INTPTLONG)];
	(shards[shardKey(name)] ??= []).push([name, p.USPS, lat, lon, 0, rank]);
	placeCount++;
}
for (const c of readTSV(requireRaw('census-gazetteer/2024_Gaz_counties_national.txt'))) {
	if (SKIP_STATES.has(c.USPS)) continue;
	(shards[shardKey(c.NAME)] ??= []).push([c.NAME, c.USPS, r4(c.INTPTLAT), r4(c.INTPTLONG), 1, 0]);
	countyCount++;
}
ensureDir(path.join(OUT, 'places'));
let biggest = 0;
for (const [k, v] of Object.entries(shards)) {
	v.sort((a, b) => b[5] - a[5] || a[0].localeCompare(b[0]));
	const s = JSON.stringify(v);
	biggest = Math.max(biggest, s.length);
	writeFileSync(path.join(OUT, 'places', `${k}.json`), s);
}
console.log(`  places: ${placeCount}, counties: ${countyCount}, in ${Object.keys(shards).length} files (largest ${(biggest / 1024).toFixed(0)} KB before compression)`);

// ---- States with bounding boxes, from the boundary GeoJSON
const statesGeo = JSON.parse(readFileSync(path.join(GEOJSON, 'states_20m.geojson'), 'utf8'));
const states = statesGeo.features.map((f) => {
	let w = 180, s = 90, e = -180, n = -90;
	const walk = (a) => {
		if (typeof a[0] === 'number') {
			// Alaska crosses the antimeridian; keep the western hemisphere part.
			if (a[0] > 0) return;
			w = Math.min(w, a[0]); e = Math.max(e, a[0]); s = Math.min(s, a[1]); n = Math.max(n, a[1]);
		} else a.forEach(walk);
	};
	walk(f.geometry.coordinates);
	return [f.properties.name, f.properties.stusps, r4(w), r4(s), r4(e), r4(n)];
}).sort((a, b) => a[0].localeCompare(b[0]));
writeFileSync(path.join(OUT, 'states.json'), JSON.stringify(states));
console.log(`  states: ${states.length}`);
