// USDA FSIS Meat, Poultry and Egg Product Inspection Directory -> GeoJSON.
// Input: data/raw/fsis/MPI_Directory_by_Establishment_Number.csv (weekly CSV from fsis.usda.gov,
// downloaded by hand because the site blocks scripts) and optionally
// data/raw/fsis/Dataset_Establishment_Demographic_Data.csv (the MPI supplement), which says what
// each plant slaughters and processes.
// Output: data/processed/geojson/fsis_establishments.geojson, static/data/est-index.json (plant
// numbers as printed on packages), static/data/fsis-summary.json (counts for the trace pages).
// Phone numbers and DUNS numbers in the file are not carried over.
import { readFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { RAW, ROOT, parseCSV, writeGeoJSON, ensureDir } from './lib.mjs';

const dir = path.join(RAW, 'fsis');
if (!existsSync(dir)) {
	console.error('Missing data/raw/fsis/. See docs manual download list, item FSIS-1.');
	process.exit(2);
}
const files = readdirSync(dir);
const pick = (re) => files.find((f) => re.test(f));
// FSIS offers the same directory sorted by number and by name; either works, the first is preferred
const mpiFile = pick(/directory.*number.*\.csv$/i) ?? pick(/directory.*\.csv$/i) ?? pick(/mpi.*\.csv$/i);
const demoFile = pick(/demographic.*\.csv$/i);
if (!mpiFile) {
	console.error('No MPI directory CSV found in data/raw/fsis/. Files present:', files);
	process.exit(2);
}
console.log(`  MPI directory: ${mpiFile}${demoFile ? `  +  supplement: ${demoFile}` : '  (no demographic supplement yet)'}`);

const norm = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase().replace(/\s+/g, '_'), v]));
const rows = parseCSV(readFileSync(path.join(dir, mpiFile), 'utf8')).map(norm);
const demo = demoFile ? parseCSV(readFileSync(path.join(dir, demoFile), 'utf8')).map(norm) : [];
const demoById = new Map(demo.map((d) => [d.establishment_id, d]));

/** "M669+P669" -> ["M669","P669"]; keeps suffix letters. */
const splitNumbers = (s) => (s ?? '').split('+').map((x) => x.trim()).filter(Boolean);
const grantTypes = (nums) => [...new Set(nums.map((n) => n[0]).filter((c) => /[A-Z]/.test(c)))];
const splitList = (s) => (s ?? '').split(/;|\|/).map((x) => x.trim()).filter(Boolean);
// A few records carry an inspector's office telephone number in the trade name column, or an email
// address after the street. This site leaves contact details out.
const CONTACT = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/;
const tradeName = (s) => (s && !CONTACT.test(s) ? s : undefined);
const noContact = (s) => (s ?? '').replace(new RegExp(CONTACT.source, 'g'), '').replace(/\s{2,}/g, ' ').trim();

// What a plant slaughters and processes, from the yes/no columns of the supplement.
const KILLS = {
	Cattle: ['beef_cow', 'steer', 'heifer', 'bull_stag', 'dairy_cow'],
	Calves: ['heavy_calf', 'bob_veal', 'formula_fed_veal', 'non_formula_fed_veal'],
	Hogs: ['market_swine', 'sow', 'roaster_swine', 'boar_stag_swine', 'stag_swine', 'feral_swine'],
	'Sheep and lambs': ['sheep', 'lamb'],
	Goats: ['goat', 'young_goat', 'adult_goat'],
	Bison: ['bison', 'buffalo', 'water_buffalo', 'cattalo', 'yak'],
	'Deer and elk': ['deer_reindeer', 'antelope', 'elk'],
	Rabbits: ['rabbit'],
	Chickens: ['young_chicken', 'light_fowl', 'heavy_fowl', 'capon'],
	Turkeys: ['young_turkey', 'young_breeder_turkey', 'old_breeder_turkey', 'fryer_roaster_turkey'],
	Ducks: ['duck'],
	Geese: ['goose'],
	'Other birds': ['pheasant', 'quail', 'guinea', 'ostrich', 'emu', 'rhea', 'squab', 'other_voluntary_poultry']
};
const MAKES = {
	Beef: ['beef'],
	Pork: ['pork'],
	'Lamb and mutton': ['sheep'],
	Goat: ['goat'],
	'Other meat': ['antelope', 'bison', 'buffalo', 'deer', 'elk', 'other_voluntary_livestock', 'rabbit', 'reindeer', 'yak'],
	Chicken: ['chicken'],
	Turkey: ['turkey'],
	'Other poultry': ['duck', 'goose', 'pigeon', 'ratite', 'exotic_poultry', 'other_voluntary_poultry'],
	Catfish: ['siluriformes'],
	'Egg products': ['egg']
};
const yes = (d, col) => /^yes$/i.test(d[col] ?? '');
const listOf = (d, groups, suffix) =>
	Object.entries(groups)
		.filter(([, cols]) => cols.some((c) => yes(d, `${c}_${suffix}`)))
		.map(([name]) => name);
const tally = (acc, names) => names.forEach((n) => (acc[n] = (acc[n] ?? 0) + 1));
const summary = { plants: 0, slaughter: 0, kills: {}, makes: {}, size: {} };

let skipped = 0;
const features = [];
for (const r of rows) {
	const lat = parseFloat(r.latitude),
		lon = parseFloat(r.longitude);
	if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) < 1) {
		skipped++;
		continue;
	}
	const numbers = splitNumbers(r.establishment_number);
	const acts = splitList(r.activities);
	const d = demoById.get(r.establishment_id) ?? {};
	const kills = listOf(d, KILLS, 'slaughter');
	const makes = listOf(d, MAKES, 'processing');
	const size = /^(very small|small|large)$/i.test(r.size ?? '') ? r.size : '';
	summary.plants++;
	if (kills.length) summary.slaughter++;
	tally(summary.kills, kills);
	tally(summary.makes, makes);
	if (size) tally(summary.size, [size]);
	features.push({
		type: 'Feature',
		geometry: { type: 'Point', coordinates: [+lon.toFixed(5), +lat.toFixed(5)] },
		properties: {
			id: r.establishment_id,
			est: numbers.join('+'),
			grants: grantTypes(numbers).join(''),
						name: r.establishment_name,
			dba: tradeName(r.dbas),
			street: noContact(r.street),
			city: r.city,
			state: r.state,
			zip: r.zip,
			county: r.county,
			fips: r.fips_code,
			size: size || undefined,
			granted: r.grant_date,
			slaughter: acts.some((a) => /slaughter/i.test(a)) ? 1 : 0,
			processing: acts.some((a) => /processing/i.test(a)) ? 1 : 0,
			egg: acts.some((a) => /egg/i.test(a)) ? 1 : 0,
			import: acts.some((a) => /import/i.test(a)) ? 1 : 0,
			activities: acts.join('; '),
			kills: kills.join(', ') || undefined,
			makes: makes.join(', ') || undefined,
			// FSIS volume classes, kept as published; the panel does not show them until their
			// definitions have been read from the FSIS documentation
			slaughter_volume: d.slaughter_volume_category || undefined,
			processing_volume: d.processing_volume_category || undefined
		}
	});
}
console.log(`  ${rows.length} rows, ${skipped} without coordinates`);
writeGeoJSON('fsis_establishments', features);

// Package-code lookup: every establishment number printed on a package maps to its plant.
// "M669+P669" yields two keys, M669 and P669, and the bare number 669 lists both.
const index = {};
for (const f of features) {
	const p = f.properties;
	const entry = [f.geometry.coordinates[0], f.geometry.coordinates[1], p.id, p.name, p.city, p.state];
	for (const n of p.est.split('+')) {
		const key = n.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^([A-Z]*)0+(?=\d)/, '$1');
		if (!key) continue;
		(index[key] ??= []).push(entry);
	}
}
ensureDir(path.join(ROOT, 'static/data'));
// the latest grant date in the file dates the directory to within a week or so
const latest = rows.map((r) => r.grant_date).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort().pop();
writeFileSync(path.join(ROOT, 'static/data/fsis-summary.json'), JSON.stringify({ file: mpiFile, latest, ...summary }));
console.log('  slaughter:', JSON.stringify(summary.kills));
console.log('  processing:', JSON.stringify(summary.makes), JSON.stringify(summary.size));
writeFileSync(path.join(ROOT, 'static/data/est-index.json'), JSON.stringify(index));
console.log(`  wrote static/data/est-index.json  (${Object.keys(index).length} establishment numbers)`);

// ---- Plants that went inactive. FSIS keeps an establishment in its inactive directory for three
// years after its status changed to inactive, so this layer reaches back three years and no further.
const inactiveFile = path.join(dir, 'inactive/MPI_Inactive_Directory_by_Establishment_Number.csv');
if (existsSync(inactiveFile)) {
	const gone = parseCSV(readFileSync(inactiveFile, 'utf8')).map(norm);
	const out = [];
	const perYear = {};
	for (const r of gone) {
		const lat = parseFloat(r.latitude),
			lon = parseFloat(r.longitude);
		const year = Number((r.inactive_effective_date ?? '').slice(0, 4));
		if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) < 1 || !year) continue;
		const acts = splitList(r.activities);
		perYear[year] = (perYear[year] ?? 0) + 1;
		out.push({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [+lon.toFixed(5), +lat.toFixed(5)] },
			properties: {
				id: `${r.establishment_id}-${year}`,
				est: splitNumbers(r.establishment_number).join('+'),
								name: r.establishment_name,
				dba: tradeName(r.dbas),
				city: r.city,
				state: r.state,
				county: r.county,
				size: /^(very small|small|large)$/i.test(r.size ?? '') ? r.size : undefined,
				activities: acts.join('; ') || undefined,
				first: r.earliest_grant_date || undefined,
				ended: r.inactive_effective_date,
				year
			}
		});
	}
	writeGeoJSON('fsis_inactive', out);
	const years = Object.keys(perYear).map(Number).sort();
	writeFileSync(
		path.join(ROOT, 'static/data/fsis-inactive-years.json'),
		JSON.stringify({ years: years.map((y) => ({ year: y, plants: perYear[y] })), from: out.map((f) => f.properties.ended).sort()[0], to: out.map((f) => f.properties.ended).sort().pop() })
	);
	console.log(`  inactive plants: ${out.length} of ${gone.length} placed;`, JSON.stringify(perYear));
}
