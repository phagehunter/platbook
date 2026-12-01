import { dataJSON, loadManifest } from '$lib/data/fetch';
import type { LngLat } from '$lib/geo';

/**
 * One search box, answered from files on this site: ZIP code areas, places and counties, states,
 * USDA establishment numbers, and names of plants, food hubs, customs ports, and freight regions.
 */
export type Hit =
	| { kind: 'zip'; label: string; sub: string; center: LngLat }
	| { kind: 'place' | 'county'; label: string; sub: string; center: LngLat }
	| { kind: 'state'; label: string; sub: string; bounds: [LngLat, LngLat] }
	| { kind: 'est'; label: string; sub: string; center: LngLat; id: string }
	| { kind: 'site'; label: string; sub: string; center: LngLat; id: string; layer: SiteLayer }
	| { kind: 'port'; label: string; sub: string; center: LngLat; code: string }
	| { kind: 'zone'; label: string; sub: string; center: LngLat; zone: number }
	| { kind: 'note'; label: string; sub: string };

type PlaceRow = [name: string, st: string, lat: number, lon: number, kind: 0 | 1, rank: number];
type StateRow = [name: string, usps: string, w: number, s: number, e: number, n: number];
/** the id of any site layer whose names are in the search list */
export type SiteLayer = string;
type NameRow = [
	name: string,
	sub: string,
	kind: 'port' | 'zone' | SiteLayer,
	id: string,
	lat: number,
	lon: number
];
type EstRow = [lon: number, lat: number, id: string, name: string, city: string, state: string];

const fold = (s: string) =>
	s
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/\bsaint\b/g, 'st')
		.replace(/\bmount\b/g, 'mt')
		.replace(/\bfort\b/g, 'ft')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

/**
 * Read an establishment number as printed inside a USDA mark: "EST. 969", "P-7091A", "M 267".
 * Returns the index keys to try, or null when the text is not an establishment number.
 * A bare number needs the word EST or a grant letter in front, since five digits alone are a ZIP code.
 */
export function parseEst(q: string): string[] | null {
	const t = q.trim().toUpperCase();
	const m = t.match(
		/^(EST(?:ABLISHMENT)?\.?\s*(?:NO\.?|NUMBER|#)?\s*)?([MPGVI])?[\s.-]*0*(\d{1,6})\s*([A-Z])?$/
	);
	if (!m) return null;
	const [, est, letter, num, suffix = ''] = m;
	if (!est && !letter) return null;
	return letter
		? [`${letter}${num}${suffix}`]
		: ['M', 'P', 'G', 'V', 'I'].map((l) => `${l}${num}${suffix}`);
}

let statesP: Promise<StateRow[]> | undefined;
const states = () => (statesP ??= dataJSON<StateRow[]>('states.json').then((s) => s ?? []));

export async function stateName(usps: string): Promise<string> {
	return (await states()).find((s) => s[1] === usps)?.[0] ?? usps;
}

let namesP: Promise<{ row: NameRow; key: string }[]> | undefined;
/** Names of plants, food hubs, customs ports, and freight regions, read on the first name search. */
const names = () =>
	(namesP ??= dataJSON<NameRow[]>('sitenames.json').then((rows) =>
		(rows ?? []).map((row) => ({ row, key: fold(row[0]) }))
	));

/** Ports and freight regions first, then names that start with the text, then names that hold it as a word. */
async function searchNames(name: string, usps: string | undefined, limit: number): Promise<Hit[]> {
	if (name.length < 3 || limit < 1) return [];
	const scored: { row: NameRow; score: number }[] = [];
	for (const { row, key } of await names()) {
		if (usps && !row[1].includes(`, ${usps}`) && !row[0].endsWith(`, ${usps}`)) continue;
		const at = key === name ? 0 : key.startsWith(name) ? 1 : key.includes(` ${name}`) ? 2 : -1;
		if (at < 0) continue;
		scored.push({ row, score: at + (row[2] === 'port' || row[2] === 'zone' ? 0 : 0.5) });
	}
	scored.sort((a, b) => a.score - b.score || a.row[0].localeCompare(b.row[0]));
	return scored.slice(0, limit).map(({ row }): Hit => {
		const [label, , kind, id, lat, lon] = row;
		const sub = row[1].replace(/\+/g, ', ');
		const center: LngLat = [lon, lat];
		if (kind === 'port') return { kind, label, sub, center, code: id };
		if (kind === 'zone') return { kind, label, sub, center, zone: Number(id) };
		return { kind: 'site', label, sub, center, id, layer: kind };
	});
}

export async function search(query: string): Promise<Hit[]> {
	const q = query.trim();
	if (q.length < 2) return [];

	// ZIP code
	if (/^\d{5}$/.test(q)) {
		const shard = await dataJSON<Record<string, [number, number]>>(`zip/${q.slice(0, 2)}.json`);
		const hit = shard?.[q.slice(2)];
		return hit
			? [
					{
						kind: 'zip',
						label: `ZIP ${q}`,
						sub: '50 miles around this ZIP code area',
						center: [hit[1], hit[0]]
					}
				]
			: [
					{
						kind: 'note',
						label: `No ZIP code area ${q}`,
						sub: 'Post office box and single-building ZIP codes have no area. Try a nearby city.'
					}
				];
	}
	if (/^\d{1,4}$/.test(q))
		return [
			{
				kind: 'note',
				label: 'ZIP codes have five digits',
				sub: 'For a plant number from a package, type EST first, for example EST 969.'
			}
		];

	// Establishment number from a package
	const keys = parseEst(q);
	if (keys) {
		const manifest = await loadManifest();
		if (!manifest?.estIndex) {
			return [
				{
					kind: 'note',
					label: 'Plant numbers are not searchable yet',
					sub: 'The USDA plant directory has not been added to this copy of the map.'
				}
			];
		}
		const index = (await dataJSON<Record<string, EstRow[]>>('est-index.json')) ?? {};
		const out: Hit[] = [];
		for (const k of keys)
			for (const r of index[k] ?? [])
				out.push({
					kind: 'est',
					label: `${k}  ${r[3]}`,
					sub: `${r[4]}, ${r[5]}`,
					center: [r[0], r[1]],
					id: r[2]
				});
		return out.length
			? out.slice(0, 8)
			: [
					{
						kind: 'note',
						label: `No plant with number ${keys.length === 1 ? keys[0] : q.toUpperCase()}`,
						sub: 'Check the number inside the USDA mark. State-inspected plants are not in the federal directory.'
					}
				];
	}

	// Place, county, or state by name, with an optional ", ST" or state name after a comma
	const [namePart, statePart] = q.split(',').map((s) => s.trim());
	const name = fold(namePart);
	if (!name) return [];
	const st = await states();
	const wantState = statePart
		? st.find(
				(s) =>
					s[1].toLowerCase() === statePart.toLowerCase() || fold(s[0]).startsWith(fold(statePart))
			)
		: undefined;
	if (statePart && !wantState && statePart.length >= 2)
		return [
			{
				kind: 'note',
				label: `No state matches "${statePart}"`,
				sub: 'Use a state name or its two-letter abbreviation.'
			}
		];

	const out: Hit[] = [];
	if (!statePart) {
		for (const s of st) {
			if (fold(s[0]).startsWith(name))
				out.push({
					kind: 'state',
					label: s[0],
					sub: 'State',
					bounds: [
						[s[2], s[3]],
						[s[4], s[5]]
					]
				});
		}
	}
	const first = name[0];
	const rows =
		(await dataJSON<PlaceRow[]>(`places/${/[a-z]/.test(first) ? first : '0'}.json`)) ?? [];
	const exact: PlaceRow[] = [];
	const prefix: PlaceRow[] = [];
	for (const r of rows) {
		if (wantState && r[1] !== wantState[1]) continue;
		const n = fold(r[0]);
		const bare =
			r[4] === 1
				? n.replace(
						/ (county|parish|borough|census area|municipality|city and borough|planning region)$/,
						''
					)
				: n;
		if (n === name || bare === name) exact.push(r);
		else if (n.startsWith(name)) prefix.push(r);
		if (exact.length + prefix.length > 400) break; // rows are sorted by size, so the rest are small
	}
	const stName = (usps: string) => st.find((s) => s[1] === usps)?.[0] ?? usps;
	const placeRows = [...exact, ...prefix];
	// Named sites share the list with places: places keep five rows when both have answers.
	const named = await searchNames(name.replace(/^port of /, ''), wantState?.[1], 8 - out.length);
	const room = 8 - Math.min(out.length, 2);
	for (const r of placeRows.slice(0, named.length ? Math.max(room - named.length, 5) : room)) {
		out.push({
			kind: r[4] === 1 ? 'county' : 'place',
			label: `${r[0]}, ${stName(r[1])}`,
			sub: r[4] === 1 ? '50 miles around the center of the county' : '50 miles around this place',
			center: [r[3], r[2]]
		});
	}
	out.push(...named.slice(0, Math.max(8 - out.length, 0)));
	return out.length
		? out.slice(0, 8)
		: [
				{
					kind: 'note',
					label: `Nothing matches "${q}"`,
					sub: 'Try a ZIP code, a city, a county, a state, or the name of a plant, a port, or a freight region.'
				}
			];
}
