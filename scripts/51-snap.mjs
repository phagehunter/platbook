// USDA SNAP-authorized retailers (current list) -> GeoJSON (stage: end uses).
// Input: data/raw/snap/snap_retailers.ndjson, saved from USDA's public feature service by
// scripts/fetch/arcgis-layer.mjs.
import { createReadStream, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { RAW, writeGeoJSON } from './lib.mjs';

const file = path.join(RAW, 'snap/snap_retailers.ndjson');
if (!existsSync(file)) {
	console.error('Missing data/raw/snap/snap_retailers.ndjson. Run scripts/fetch/arcgis-layer.mjs on the layer address in data/sources.json.');
	process.exit(2);
}
const SKIP_STATES = new Set(['PR', 'VI', 'GU', 'AS', 'MP']);
const clean = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
const features = [];
const types = {};
let skipped = 0;
for await (const line of createInterface({ input: createReadStream(file) })) {
	if (!line) continue;
	const r = JSON.parse(line);
	const lon = r._lon ?? r.Longitude, lat = r._lat ?? r.Latitude;
	if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) < 1 || SKIP_STATES.has(r.State)) {
		skipped++;
		continue;
	}
	const type = clean(r.Store_Type) || 'Other';
	types[type] = (types[type] ?? 0) + 1;
	features.push({
		type: 'Feature',
		geometry: { type: 'Point', coordinates: [+lon.toFixed(5), +lat.toFixed(5)] },
		properties: {
			id: String(r.Record_ID),
			name: clean(r.Store_Name),
			type,
			street: [clean(r.Store_Street_Address), clean(r.Additonal_Address)].filter(Boolean).join(', '),
			city: clean(r.City),
			state: clean(r.State),
			zip: clean(r.Zip_Code),
			county: clean(r.County).replace(/\w\S*/g, (w) => w[0] + w.slice(1).toLowerCase())
		}
	});
}
console.log(`  ${features.length} retailers (${skipped} outside the 50 states and DC or without coordinates)`);
console.log('  ' + Object.entries(types).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join(', '));
writeGeoJSON('snap_retailers', features);
