// Download every record of a public ArcGIS feature layer to newline-delimited JSON.
// Usage: node scripts/fetch/arcgis-layer.mjs <layer url> <output .ndjson> [where clause]
// One request at a time with a short pause, in pages of the size the server allows.
import { createWriteStream, writeFileSync } from 'node:fs';

const [, , layerUrl, outFile, where = '1=1'] = process.argv;
if (!layerUrl || !outFile) {
	console.error('Usage: node scripts/fetch/arcgis-layer.mjs <layer url> <output .ndjson> [where]');
	process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJSON(url, params, tries = 4) {
	const u = `${url}?${new URLSearchParams({ f: 'json', ...params })}`;
	for (let i = 1; ; i++) {
		try {
			const r = await fetch(u);
			const j = await r.json();
			if (j.error) throw new Error(JSON.stringify(j.error));
			return j;
		} catch (e) {
			if (i >= tries) throw e;
			await sleep(1500 * i);
		}
	}
}

const info = await getJSON(layerUrl, {});
const oid = info.objectIdField ?? info.fields.find((f) => f.type === 'esriFieldTypeOID')?.name ?? 'OBJECTID';
const page = Math.min(info.maxRecordCount ?? 1000, 2000);
const { count } = await getJSON(`${layerUrl}/query`, { where, returnCountOnly: 'true' });
console.log(`${info.name}: ${count} records, ${page} per request`);

const out = createWriteStream(outFile);
let got = 0;
for (let offset = 0; offset < count; offset += page) {
	const j = await getJSON(`${layerUrl}/query`, {
		where,
		outFields: '*',
		outSR: '4326',
		returnGeometry: 'true',
		orderByFields: oid,
		resultOffset: String(offset),
		resultRecordCount: String(page)
	});
	for (const f of j.features) {
		const g = f.geometry;
		out.write(JSON.stringify({ ...f.attributes, _lon: g?.x ?? null, _lat: g?.y ?? null }) + '\n');
		got++;
	}
	if ((offset / page) % 25 === 0) console.log(`  ${got} / ${count}`);
	await sleep(120);
}
await new Promise((r) => out.end(r));
writeFileSync(
	outFile.replace(/\.ndjson$/, '.meta.json'),
	JSON.stringify({ layerUrl, where, name: info.name, count, got, retrieved: new Date().toISOString(), lastEdit: info.editingInfo?.dataLastEditDate ?? null }, null, 2)
);
console.log(`done: ${got} records -> ${outFile}`);
