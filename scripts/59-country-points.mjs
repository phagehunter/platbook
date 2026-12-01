// Natural Earth 1:50m countries -> one point per trade partner country, keyed by the Census
// Bureau's country code, for drawing lines between ports and countries.
//   data/processed/country_points.json   { "5700": [lon, lat], ... }
//
// Each point is the label point Natural Earth publishes for the country, which sits inside its
// main landmass. Census codes are matched to Natural Earth by two-letter ISO code; the few Census
// codes that are not ISO codes are matched by hand in ALIAS. France's overseas departments and a
// few small territories are not separate shapes in the file and get no point.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as shapefile from 'shapefile';
import { RAW, ROOT, ensureDir } from './lib.mjs';

const SHP = path.join(RAW, 'natural-earth/ne_50m_admin_0_countries/ne_50m_admin_0_countries.shp');
const CODES = path.join(RAW, 'census-trade/schedule-c-country.txt');
if (!existsSync(SHP) || !existsSync(CODES)) {
	console.log('  skip country points: Natural Earth file or Census country list not downloaded');
	process.exit(0);
}

// Census two-letter code -> the code Natural Earth uses
const ALIAS = { KV: 'XK', GZ: 'PS', WE: 'PS' };
const clean = (v) => String(v ?? '').replace(/\0/g, '').trim();

const byIso = {};
const src = await shapefile.open(SHP, SHP.replace(/\.shp$/, '.dbf'), { encoding: 'utf8' });
for (let r = await src.read(); !r.done; r = await src.read()) {
	const p = r.value.properties;
	const point = [Number(p.LABEL_X), Number(p.LABEL_Y)];
	if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) continue;
	// ISO_A2 is "-99" for a few countries (France, Norway); ISO_A2_EH carries the usual code
	for (const iso of new Set([clean(p.ISO_A2), clean(p.ISO_A2_EH)]))
		if (/^[A-Z]{2}$/.test(iso) && !byIso[iso]) byIso[iso] = point;
}

const out = {};
const missing = [];
for (const line of readFileSync(CODES, 'latin1').split('\n')) {
	const m = line.match(/^(\d{4})\s*\|\s*(.*?)\s*\|\s*([A-Z]{2})\s*$/);
	if (!m) continue;
	const pt = byIso[ALIAS[m[3]] ?? m[3]];
	if (pt) out[m[1]] = [Math.round(pt[0] * 100) / 100, Math.round(pt[1] * 100) / 100];
	else missing.push(`${m[1]} ${m[2]}`);
}
ensureDir(path.join(ROOT, 'data/processed'));
writeFileSync(path.join(ROOT, 'data/processed/country_points.json'), JSON.stringify(out));
console.log(`  country points: ${Object.keys(out).length} of ${Object.keys(out).length + missing.length} Census country codes placed`);
console.log(`    no shape in the file: ${missing.join('; ')}`);
console.log('   ', ['5700', '2010', '1220', '4279', '5820', '5590', '6021'].map((c) => `${c} ${out[c]}`).join('; '));
