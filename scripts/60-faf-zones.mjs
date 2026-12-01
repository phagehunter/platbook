// Freight Analysis Framework regions (FAF5 zones) -> GeoJSON for tiles, plus one anchor point per
// region for drawing flow lines.
//   data/processed/geojson/faf_zones.geojson     { zone, name }
//   static/data/flows/zones.json                 { "190": ["Iowa", lon, lat], ... }
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import shapefile from 'shapefile';
import { RAW, ROOT, ensureDir, writeGeoJSON } from './lib.mjs';

const SHP = path.join(RAW, 'faf/zones/2017_CFS_Metro_Areas_with_FAF.shp');
if (!existsSync(SHP)) {
	console.log('  skip freight regions: zone boundary file not downloaded');
	process.exit(0);
}

const STATE = {
	AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
	DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
	IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
	MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
	NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
	NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
	RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
	VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming'
};

/** "Chicago IL-IN-WI (IL Part)" -> "Chicago area, Illinois part"; "Rest of TX" -> "Rest of Texas". */
function zoneName(raw) {
	const s = raw.replace(/\s*CFS Area/, '').replace(/\s+/g, ' ').trim();
	let m = s.match(/^Rest of ([A-Z]{2})$/);
	if (m) return `Rest of ${STATE[m[1]]}`;
	m = s.match(/^(.*?) [A-Z]{2}(?:-[A-Z]{2})+ \(([A-Z]{2}) Part\)$/);
	if (m) return m[2] === 'DC' ? `${m[1]} area, District of Columbia` : `${m[1]} area, ${STATE[m[2]]} part`;
	m = s.match(/^(.*?) ([A-Z]{2})$/);
	if (m) return `${m[1].replace('--', '-').replace('--', '-')} area, ${STATE[m[2]]}`;
	return s; // a whole state
}

const ringArea = (r) => {
	let a = 0;
	for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
	return a / 2;
};
function centroid(r) {
	let x = 0, y = 0, a = 0;
	for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
		const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
		x += (r[j][0] + r[i][0]) * f;
		y += (r[j][1] + r[i][1]) * f;
		a += f;
	}
	return [x / (3 * a), y / (3 * a)];
}
const inRing = (p, r) => {
	let inside = false;
	for (let i = 0, j = r.length - 1; i < r.length; j = i++)
		if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0])
			inside = !inside;
	return inside;
};
const inPolygon = (p, poly) => inRing(p, poly[0]) && !poly.slice(1).some((h) => inRing(p, h));

/** A point inside the region's largest piece: its centroid, or the middle of the widest span at that latitude. */
function anchor(geom) {
	const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
	const poly = polys.reduce((a, b) => (Math.abs(ringArea(a[0])) >= Math.abs(ringArea(b[0])) ? a : b));
	const c = centroid(poly[0]);
	if (inPolygon(c, poly)) return c;
	const xs = [];
	for (const r of poly)
		for (let i = 0, j = r.length - 1; i < r.length; j = i++)
			if (r[i][1] > c[1] !== r[j][1] > c[1]) xs.push(((r[j][0] - r[i][0]) * (c[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]);
	xs.sort((a, b) => a - b);
	let best = [c[0], 0];
	for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > best[1]) best = [(xs[i] + xs[i + 1]) / 2, xs[i + 1] - xs[i]];
	return [best[0], c[1]];
}

const src = await shapefile.open(SHP);
const features = [];
const zones = {};
for (let r = await src.read(); !r.done; r = await src.read()) {
	const p = r.value.properties;
	const zone = Number(p.FAF_Zone);
	const name = zoneName(p.FAF_Zone_D);
	const [lon, lat] = anchor(r.value.geometry);
	zones[zone] = [name, Math.round(lon * 1e3) / 1e3, Math.round(lat * 1e3) / 1e3];
	features.push({ type: 'Feature', properties: { zone, name }, geometry: r.value.geometry });
}
features.sort((a, b) => a.properties.zone - b.properties.zone);
writeGeoJSON('faf_zones', features);
ensureDir(path.join(ROOT, 'static/data/flows'));
writeFileSync(path.join(ROOT, 'static/data/flows/zones.json'), JSON.stringify(zones));
console.log(`  freight regions: ${features.length}`);
console.log('   ', [61, 111, 171, 190, 363, 372, 489].map((z) => `${z} ${zones[z][0]} (${zones[z][1]}, ${zones[z][2]})`).join('; '));
