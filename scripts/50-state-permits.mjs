// State-published permits for animal feeding operations -> one GeoJSON (stage: production).
// Sources are the agencies' own open map layers, saved as newline-delimited JSON by
// scripts/fetch/arcgis-layer.mjs. Each state's fields are mapped to one shape:
//   id, st, state, name, permit, status, kind (swine | cattle | dairy | poultry | mixed), animals, county
// Left out on purpose: owner names, phone numbers, and mailing addresses. Many permit holders are
// individuals, and the map identifies an operation by its permitted facility name and permit number.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { RAW, writeGeoJSON } from './lib.mjs';

const dir = path.join(RAW, 'state-permits');
const load = (f) => (existsSync(path.join(dir, f)) ? readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const n = (v) => Number(v) || 0;
const fmt = (v) => n(v).toLocaleString('en-US');
const title = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
const year = (ms) => (ms ? new Date(ms).getUTCFullYear() : undefined);

const features = [];
const push = (lon, lat, props) => {
	if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) < 1) return;
	features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [+lon.toFixed(5), +lat.toFixed(5)] }, properties: props });
};

// ---- North Carolina DEQ, Division of Water Resources: one row per animal type per permit
{
	const rows = load('nc_deq_animal_permits.ndjson').filter((r) => r.PERMIT_STATUS === 'Active' && r.FACILITY_STATUS === 'Active');
	const byPermit = new Map();
	for (const r of rows) byPermit.set(r.PERMITNUMBER, [...(byPermit.get(r.PERMITNUMBER) ?? []), r]);
	for (const [permit, list] of byPermit) {
		const r = list[0];
		const kinds = new Set(list.map((x) => (/swine/i.test(x.DESC_) ? 'swine' : /milk|dairy/i.test(x.DESC_) ? 'dairy' : /cattle|beef/i.test(x.DESC_) ? 'cattle' : /poultry|layer|turkey|broiler/i.test(x.DESC_) ? 'poultry' : 'mixed')));
		push(r._lon, r._lat, {
			id: `nc-${permit}`,
			st: 'NC',
			state: 'North Carolina',
			name: title(r.FACILITY),
			permit,
			permit_type: title(r.PERMIT_TYPE),
			kind: kinds.size === 1 ? [...kinds][0] : 'mixed',
			animals: list.filter((x) => n(x.ALLOW_COUNT)).map((x) => `${fmt(x.ALLOW_COUNT)} ${title(x.DESC_).toLowerCase().replace(' - ', ', ')}`).join('; '),
			head: list.reduce((a, x) => a + n(x.ALLOW_COUNT), 0),
			basis: 'animals the permit allows',
			county: title(r.COUNTY),
			since: year(r.ORIGINAL_ISSUED_DT),
			inspected: year(r.LAST_INSPECTION_DT)
		});
	}
	console.log(`  North Carolina: ${byPermit.size} active permits`);
}

// ---- Michigan EGLE, Water Resources Division: one row per CAFO, with reported animal numbers
{
	const rows = load('mi_egle_cafo_2024.ndjson').filter((r) => r.PermitStatus !== 'Expired');
	const TYPES = [
		['MatureDairyCattle', 'mature dairy cattle'],
		['CattleAllExceptMatureDairyCattl', 'other cattle'],
		['VealCalves', 'veal calves'],
		['SwineOver55lbs', 'swine over 55 lb'],
		['SwineUnder55lbs', 'swine under 55 lb'],
		['ChickensAllExceptLayers', 'chickens other than layers'],
		['ChickenLayers', 'laying hens'],
		['Turkeys', 'turkeys'],
		['Horses', 'horses']
	];
	for (const r of rows) {
		const dairy = n(r.MatureDairyCattle);
		const kind = r.AnimalType === 'Swine' ? 'swine' : /chicken|turkey/i.test(r.AnimalType) ? 'poultry' : r.AnimalType === 'Cattle' ? (dairy > n(r.CattleAllExceptMatureDairyCattl) ? 'dairy' : 'cattle') : 'mixed';
		push(r._lon, r._lat, {
			id: `mi-${r.PermitNumber}`,
			st: 'MI',
			state: 'Michigan',
			name: title(r.SiteName).replace(/-CAFO$/i, ''),
			permit: r.PermitNumber,
			permit_type: title(r.PermitCategory),
			kind,
			animals: TYPES.filter(([k]) => n(r[k])).map(([k, label]) => `${fmt(r[k])} ${label}`).join('; '),
			head: TYPES.reduce((a, [k]) => a + n(r[k]), 0),
			basis: `animals reported for ${r.ReportYear}`,
			county: title(r.County),
			since: year(r.IssueDateFirstPermit),
			waste_liquid_gal: n(r.WasteTotalLiquidGal) || undefined,
			waste_dry_tons: n(r.WasteTotalDryTons) || undefined
		});
	}
	console.log(`  Michigan: ${rows.length} permitted operations`);
}

// ---- Missouri DNR, Water Protection Program: several permitted features per permit; keep the primary
{
	const rows = load('mo_dnr_afo.ndjson').filter((r) => r.PRIMARY_PF === 'Y' && r.STATUS === 'Effective');
	const TYPES = [
		['SW_OVR_55', 'swine over 55 lb'],
		['SW_UND_55', 'swine under 55 lb'],
		['BROILERS', 'broilers'],
		['LAYERS', 'laying hens'],
		['PULLETS', 'pullets'],
		['TURKEYS', 'turkeys'],
		['DAIRY', 'dairy cattle'],
		['BEEF', 'beef cattle'],
		['GOAT', 'goats'],
		['HORSE', 'horses']
	];
	for (const r of rows) {
		const d = title(r.SIC_DESC);
		const kind = /hog/i.test(d) ? 'swine' : /chicken|turkey|poultry/i.test(d) ? 'poultry' : /dairy/i.test(d) ? 'dairy' : /beef|cattle/i.test(d) ? 'cattle' : 'mixed';
		push(r._lon, r._lat, {
			id: `mo-${r.PERMIT_ID}`,
			st: 'MO',
			state: 'Missouri',
			name: title(r.FAC_NAME),
			permit: r.PERMIT_ID,
			permit_type: `${title(r.P_CAT)}`,
			kind,
			animals: TYPES.filter(([k]) => n(r[k])).map(([k, label]) => `${fmt(r[k])} ${label}`).join('; '),
			head: TYPES.reduce((a, [k]) => a + n(r[k]), 0),
			basis: 'animals on the permit',
			animal_units: n(r.PF_TOTALAU) || undefined,
			county: title(r.FAC_COUNTY),
			since: year(r.PF_INITIAL)
		});
	}
	console.log(`  Missouri: ${rows.length} effective permits`);
}

// ---- Iowa DNR: every active facility of 300 animal units or more, converted from the agency's
// geodatabase by 49-iowa-afo.py. Capacity is in animal units, which weight each animal by size.
{
	const f = path.join(RAW, '../processed/ia_dnr_afo.ndjson');
	const rows = existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
	for (const r of rows) {
		push(r._lon, r._lat, {
			id: `ia-${r.id}`,
			st: 'IA',
			state: 'Iowa',
			name: title(r.name),
			permit: String(r.id),
			permit_type: [r.type, r.plan && r.plan !== 'NULL' ? `plan on file: ${r.plan}` : ''].filter(Boolean).join('; '),
			kind: r.kind === 'other' ? 'mixed' : r.kind,
			animals: r.animals,
			basis: 'animal units of capacity, which weight each animal by its size; 750 finishing hogs are 300 units',
			animal_units: r.units || undefined,
			county: title(r.county),
			since: r.since ?? undefined
		});
	}
	console.log(`  Iowa: ${rows.length} facilities of 300 animal units or more`);
}

writeGeoJSON('animal_permits', features);
