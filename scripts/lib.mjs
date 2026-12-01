import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

export const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
export const RAW = path.join(ROOT, 'data/raw');
export const GEOJSON = path.join(ROOT, 'data/processed/geojson');
export const TILES = path.join(ROOT, 'static/tiles');

export function ensureDir(p) {
	mkdirSync(p, { recursive: true });
}

export function writeGeoJSON(name, features, meta = {}) {
	ensureDir(GEOJSON);
	const out = path.join(GEOJSON, `${name}.geojson`);
	writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', ...meta, features }));
	const mb = (statSync(out).size / 1e6).toFixed(1);
	console.log(`  wrote ${path.relative(ROOT, out)}  (${features.length} features, ${mb} MB)`);
	return out;
}

export function sha256(file) {
	return createHash('sha256').update(readFileSync(file)).digest('hex');
}

export function requireRaw(relPath, hint) {
	const p = path.join(RAW, relPath);
	if (!existsSync(p)) {
		console.error(`\nMissing raw file: data/raw/${relPath}\n${hint ?? ''}\n`);
		process.exit(2);
	}
	return p;
}

/** Parse a CSV with quoted fields into objects keyed by header. Small files only. */
export function parseCSV(text) {
	const rows = [];
	let row = [],
		field = '',
		q = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (q) {
			if (c === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i++;
				} else q = false;
			} else field += c;
		} else if (c === '"') q = true;
		else if (c === ',') {
			row.push(field);
			field = '';
		} else if (c === '\n' || c === '\r') {
			if (c === '\r' && text[i + 1] === '\n') i++;
			row.push(field);
			field = '';
			if (row.length > 1 || row[0] !== '') rows.push(row);
			row = [];
		} else field += c;
	}
	if (field !== '' || row.length) {
		row.push(field);
		rows.push(row);
	}
	const header = rows.shift().map((h) => h.replace(/^﻿/, '').trim());
	return rows.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

export function loadSources() {
	return JSON.parse(readFileSync(path.join(ROOT, 'data/sources.json'), 'utf8'));
}
