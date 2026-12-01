/**
 * Commodity traces: one commodity followed through the stages of the system, with every figure
 * computed from the data files the map itself reads. Runs at build time only.
 */
import type { StageId } from '$lib/config/stages';
import { fmtShare, fmtTons, type FlowData, type FlowIndex, type Zones } from '$lib/map/flows';
import { fmtUSD, type Dir, type TradeData, type TradeIndex } from '$lib/map/trade';

export interface Step {
	stage: StageId;
	title: string;
	text: string[];
	tables?: { title: string; rows: [string, string][] }[];
	/** query string and hash for the map view that shows this step */
	map?: { href: string; label: string };
	/**
	 * The site layers to show while this step is on the map. Without it, the step shows the layers
	 * of its own stage that start switched on. An empty list shows none.
	 */
	layers?: string[];
	/** a limit that belongs to this step alone */
	limit?: string;
	/** the kind of figure the step uses, which decides the notes in "Reading these figures" */
	kind?: 'ag' | 'freight' | 'trade';
	sources: string[];
}
export interface Trace {
	id: string;
	name: string;
	summary: string;
	intro: string;
	steps: Step[];
	/** limits that apply to several steps, each stated once */
	reading: string[];
	/** stages this trace passes through that the map does not show yet */
	missing: { stage: StageId; text: string }[];
}

// The files are read as text when the site is built. A file that does not exist yet is skipped,
// and the step that needs it is left out of the trace.
const RAW = import.meta.glob<string>(
	[
		'/static/data/ag/*.json',
		'/static/data/{counties,consolidation,ethanol-years,states,biofuel-feedstocks,fsis-summary,coverage}.json',
		'/static/data/flows/{index,zones,01,02,03,05}.json',
		'/static/data/trade/{index,02,04,10,12,15,23,31,41}.json',
		'/data/processed/geojson/{animal_permits,biodiesel_plants,hatcheries,poultry_dealers,milk_plants,milk_stations,livestock_markets,farm_gas}.geojson'
	],
	{ query: '?raw', import: 'default', eager: true }
);
function read<T>(rel: string): T | null {
	const text = RAW[`/${rel}`];
	return text ? (JSON.parse(text) as T) : null;
}
const data = <T>(rel: string) => read<T>(`static/data/${rel}`);
const int = (n: number) => Math.round(n).toLocaleString('en-US');
/** EIA's yearly feedstock totals, in million pounds; a series is null when a month was withheld. */
const feedstocks = () =>
	data<{ year: number; corn: number | null; soy_biodiesel: number | null }>(
		'biofuel-feedstocks.json'
	);
const billionLb = (mmlb: number) =>
	`${(mmlb / 1000).toFixed(mmlb >= 100000 ? 0 : 1)} billion pounds`;
const millions = (n: number) => `${(n / 1e6).toFixed(1)} million`;

type AgFile = { years: number[]; v: Record<string, (number | 'D' | null)[]> };
type Counties = Record<string, [string, string, number]>;

/** County sums for one census item: total of published counties, counts, and the largest counties. */
function ag(id: string) {
	const f = data<AgFile>(`ag/${id}.json`);
	const counties = data<Counties>('counties.json');
	if (!f || !counties) return null;
	const yi = f.years.length - 1;
	const rows = Object.entries(f.v).map(([fips, v]) => ({ fips, v: v[yi] }));
	const known = rows.filter(
		(r): r is { fips: string; v: number } => typeof r.v === 'number' && r.v > 0
	);
	known.sort((a, b) => b.v - a.v);
	return {
		year: f.years[yi],
		total: known.reduce((a, r) => a + r.v, 0),
		counties: known.length,
		withheld: rows.filter((r) => r.v === 'D').length,
		top: known.slice(0, 5).map((r) => ({
			name: `${counties[r.fips]?.[0] ?? r.fips}, ${counties[r.fips]?.[1] ?? ''}`,
			v: r.v
		}))
	};
}

function flow(sctg: string) {
	const index = data<FlowIndex>('flows/index.json');
	const f = data<FlowData>(`flows/${sctg}.json`);
	const zones = data<Zones>('flows/zones.json');
	const c = index?.commodities.find((x) => x.id === sctg);
	if (!index || !f || !zones || !c) return null;
	const yi = index.years.length - 1;
	const top = f.od
		.map((r) => ({ o: r[0], d: r[1], t: r[2 + yi] as number }))
		.sort((a, b) => b.t - a.t)
		.slice(0, 5)
		.map((r) => ({ name: `${zones[r.o]?.[0]} to ${zones[r.d]?.[0]}`, t: r.t }));
	return {
		year: index.years[yi],
		label: c.label,
		note: c.note,
		total: c.total[yi],
		within: c.within[yi] / c.total[yi],
		modes: c.modes,
		top
	};
}

function trade(goods: string, dir: Dir) {
	const index = data<TradeIndex>('trade/index.json');
	const f = data<TradeData>(`trade/${goods}.json`);
	const g = index?.goods.find((x) => x.id === goods);
	if (!index || !f || !g) return null;
	const yi = index.years.length - 1;
	const rank = (m: Record<string, number[]>, name: (k: string) => string) =>
		Object.entries(m)
			.map(([k, v]) => ({ name: name(k), v: v[yi] }))
			.filter((r) => r.v > 0)
			.sort((a, b) => b.v - a.v)
			.slice(0, 5);
	return {
		year: index.years[yi],
		label: g.label,
		note: g.note,
		total: g[dir][yi],
		ports: rank(f[dir].p, (k) => index.ports[k]?.[0] ?? k),
		countries: rank(f[dir].c, (k) => index.countries[k] ?? k),
		notice: index.notice
	};
}

type Series = { id: string; points: [number, number, string?][]; animals?: [number, number][] };
/** The national count of animals behind a farm-count series, for its latest census. */
function nationalAnimals(id: string) {
	const doc = data<{ groups: { series: Series[] }[] }>('consolidation.json');
	const s = doc?.groups.flatMap((g) => g.series).find((x) => x.id === id);
	const last = s?.animals?.[s.animals.length - 1];
	return last ? { year: last[0], n: last[1] } : null;
}
function series(id: string) {
	const doc = data<{ groups: { series: Series[] }[] }>('consolidation.json');
	const s = doc?.groups.flatMap((g) => g.series).find((x) => x.id === id);
	if (!s || !s.points.length) return null;
	const first = s.points[0];
	const last = s.points[s.points.length - 1];
	const when = (p: [number, number, string?]) => p[2] ?? String(p[0]);
	return { first: first[1], firstWhen: when(first), last: last[1], lastWhen: when(last) };
}

function permits(kind: string) {
	const f = read<{ features: { properties: { state: string; kind: string } }[] }>(
		'data/processed/geojson/animal_permits.geojson'
	);
	if (!f) return null;
	const by: Record<string, number> = {};
	for (const x of f.features)
		if (x.properties.kind === kind) by[x.properties.state] = (by[x.properties.state] ?? 0) + 1;
	return Object.entries(by).sort((a, b) => b[1] - a[1]);
}

type Draft = Omit<Trace, 'reading'>;

const WORDS = [
	'zero',
	'one',
	'two',
	'three',
	'four',
	'five',
	'six',
	'seven',
	'eight',
	'nine',
	'ten',
	'eleven',
	'twelve',
	'thirteen',
	'fourteen',
	'fifteen'
];

/** "Among the thirteen crops on this map, soybeans and corn for grain cover the most acres: ..." */
function largestCrops(): string {
	const index = data<{ items: { id: string; label: string; group: string }[] }>('ag/index.json');
	const crops = (index?.items ?? []).filter((i) => i.group === 'Crops');
	const ranked = crops
		.map((i) => ({ label: i.label.toLowerCase(), a: ag(i.id) }))
		.filter((r): r is { label: string; a: NonNullable<ReturnType<typeof ag>> } => !!r.a)
		.sort((x, y) => y.a.total - x.a.total);
	if (ranked.length < 2) return '';
	const [first, second] = ranked;
	return `Among the ${WORDS[crops.length] ?? crops.length} crops on this map, ${first.label} and ${second.label} cover the most acres: ${millions(first.a.total)} and ${millions(second.a.total)} in the ${first.a.year} census.`;
}

/** "Counties in Iowa, Minnesota, and North Carolina held the most hogs in the 2022 census: ..." */
function largestStates(id: string, noun: string, fmt: (n: number) => string = millions): string {
	const f = data<AgFile>(`ag/${id}.json`);
	const counties = data<Counties>('counties.json');
	const states = data<[string, string][]>('states.json');
	if (!f || !counties || !states) return '';
	const yi = f.years.length - 1;
	const sum: Record<string, number> = {};
	for (const [fips, v] of Object.entries(f.v)) {
		const st = counties[fips]?.[1];
		if (st && typeof v[yi] === 'number') sum[st] = (sum[st] ?? 0) + (v[yi] as number);
	}
	const top = Object.entries(sum)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 3)
		.map(([st, n]) => ({ name: states.find((s) => s[1] === st)?.[0] ?? st, n }));
	if (top.length < 3) return '';
	return `${top[0].name}, ${top[1].name}, and ${top[2].name} had the most ${noun} in the ${f.years[yi]} census: ${fmt(top[0].n)}, ${fmt(top[1].n)}, and ${fmt(top[2].n)}, counting the counties with a published figure.`;
}

const usd = (rows: { name: string; v: number }[]): [string, string][] =>
	rows.map((r) => [r.name, fmtUSD(r.v)]);
/** Limits shared by several steps. Each is stated once, at the end of a trace. */
const READING = {
	ag: "County figures add up the counties that have a published figure. They leave out counties where USDA withholds the figure to protect a single operation, so USDA's national figure is higher.",
	freight:
		'Freight figures are modeled estimates. Each leg of a trip inside the country is counted, so a load that changes from truck to rail is counted twice.',
	trade:
		'Dollar amounts are not adjusted for inflation. A port figure shows where goods crossed the border and says nothing about where they were grown or used.'
};

function production(
	id: string,
	noun: string,
	unit: string,
	href: string,
	/** "is grown", "are grown", or "are raised" */
	verb: string,
	/** "it" or "them" */
	they: string
): Step | null {
	const a = ag(id);
	if (!a) return null;
	return {
		stage: 'production',
		title: `Where ${noun} ${verb}`,
		text: [
			unit === 'acres'
				? `The ${a.year} Census of Agriculture counted ${millions(a.total)} acres of ${noun} harvested in ${int(a.counties)} counties. Another ${int(a.withheld)} counties grew ${they} and have no published figure.`
				: `The ${a.year} Census of Agriculture counted ${millions(a.total)} ${noun} in ${int(a.counties)} counties. Another ${int(a.withheld)} counties had ${they} and have no published figure.`
		],
		tables: [
			{
				title: `Largest counties, ${a.year}`,
				rows: a.top.map((r) => [r.name, `${int(r.v)} ${unit}`])
			}
		],
		map: { href, label: 'Open the county map' },
		kind: 'ag',
		sources: ['nass-census-of-agriculture']
	};
}

function freight(sctg: string, title: string, lead: string): Step | null {
	const f = flow(sctg);
	if (!f) return null;
	const modes = f.modes
		.slice(0, 3)
		.map(([m, s]) => `${m.toLowerCase()} ${fmtShare(s)}`)
		.join(', ');
	return {
		stage: 'distribution',
		title,
		text: [
			lead,
			`An estimated ${fmtTons(f.total)} of freight in this group moved in ${f.year}, and ${Math.round(f.within * 100)}% of it stayed inside one region. By weight: ${modes}.`
		],
		tables: [
			{
				title: `Largest flows between regions, ${f.year}`,
				rows: f.top.map((r) => [r.name, fmtTons(r.t)])
			}
		],
		map: { href: `?ag=off&fl=${sctg}`, label: 'Open the freight flows' },
		kind: 'freight',
		sources: ['faf5']
	};
}

function ports(
	goods: string,
	dir: Dir,
	title: string,
	lead: string,
	stage: StageId = 'distribution'
): Step | null {
	const t = trade(goods, dir);
	if (!t) return null;
	const word = dir === 'imp' ? 'imported' : 'exported';
	return {
		stage,
		title,
		text: [lead, `${fmtUSD(t.total)} of goods in this group were ${word} in ${t.year}.`],
		tables: [
			{ title: `Largest ports, ${t.year}`, rows: usd(t.ports) },
			{
				title: dir === 'imp' ? 'Largest countries of origin' : 'Largest countries of destination',
				rows: usd(t.countries)
			}
		],
		map: {
			href: `?ag=off&tr=${goods}${dir === 'exp' ? '&td=e' : ''}`,
			label: 'Open the port map'
		},
		limit: t.notice,
		kind: 'trade',
		sources: ['census-port-trade']
	};
}

function seedAndFertilizer(seedId: string, crop: string): Step | null {
	const s = series(seedId);
	const f = trade('31', 'imp');
	if (!s && !f) return null;
	const text: string[] = [];
	if (s)
		text.push(
			`The two largest seed companies held ${s.first}% of retail ${crop} seed sales in ${s.firstWhen} and ${s.last}% in ${s.lastWhen}, according to a USDA Economic Research Service report. That report gives the last figure as an estimate.`
		);
	if (f)
		text.push(
			`${fmtUSD(f.total)} of fertilizer was imported in ${f.year} for all crops together. The map shows the ports where it entered.`
		);
	return {
		stage: 'inputs',
		title: 'Seed and fertilizer',
		text,
		tables: f ? [{ title: `Largest fertilizer import ports, ${f.year}`, rows: usd(f.ports) }] : [],
		map: f ? { href: '?ag=off&tr=31', label: 'Open fertilizer imports by port' } : undefined,
		limit:
			'Seed plants, fertilizer plants, and farm supply dealers are not on the map yet. The fertilizer figure covers every crop.',
		sources: [...(s ? ['ers-eib-256'] : []), ...(f ? ['census-port-trade'] : [])]
	};
}

function corn(): Draft {
	const eth = data<{ years: { year: number; plants: number; capacity_mgy: number }[] }>(
		'ethanol-years.json'
	)?.years;
	const e = eth?.[eth.length - 1];
	const top4 = series('ethanol-top4');
	const fed = feedstocks();
	const steps: (Step | null)[] = [
		seedAndFertilizer('seed-corn', 'corn'),
		production('corn', 'corn for grain', 'acres', '?ag=corn', 'is grown', 'it'),
		freight(
			'02',
			'How grain moves between regions',
			'Freight records group corn with wheat, rice, sorghum, and other cereal grains.'
		),
		e
			? {
					stage: 'byproducts',
					title: 'Ethanol plants',
					text: [
						`${e.plants} fuel ethanol plants were listed on January 1, ${e.year}, with a combined capacity of ${(e.capacity_mgy / 1000).toFixed(1)} billion gallons a year.`,
						...(fed?.corn
							? [
									`Biofuel plants used ${billionLb(fed.corn)} of corn in ${fed.year}, according to the Energy Information Administration.`
								]
							: []),
						...(top4
							? [
									`The four largest operators held ${top4.first}% of listed capacity in ${top4.firstWhen} and ${top4.last}% in ${top4.lastWhen}, counting each plant by the name on its filing.`
								]
							: [])
					],
					map: { href: '?ag=corn', label: 'Open ethanol plants over corn acres' },
					layers: ['ethanol'],
					limit:
						'The federal list gives capacity, which is what a plant can make in a year. It does not report how much corn each plant bought.',
					sources: ['eia-ethanol-capacity', ...(fed?.corn ? ['eia-biofuel-feedstocks'] : [])]
				}
			: null,
		ports(
			'10',
			'exp',
			'Where grain leaves the country',
			'Trade records group corn with wheat, rice, sorghum, barley, and oats.'
		)
	];
	return {
		id: 'corn',
		name: 'Corn',
		summary: 'From seed and fertilizer to county acres, freight, ethanol plants, and export ports.',
		intro: `${largestCrops()} This page follows corn through the stages that the map can show today.`,
		steps: steps.filter((s): s is Step => !!s),
		missing: [
			{
				stage: 'aggregation',
				text: 'Grain elevators and warehouses, where corn is bought, dried, and stored.'
			},
			{
				stage: 'transformation',
				text: 'Feed mills, wet mills that make corn syrup and starch, and dry mills.'
			},
			{
				stage: 'enduse',
				text: 'Feedlots, hog barns, and poultry houses as buyers of feed. The county totals show the animals, and no record links a farm to its feed supplier.'
			}
		]
	};
}

function soybeans(): Draft {
	const bd = read<{ features: unknown[] }>('data/processed/geojson/biodiesel_plants.geojson');
	const meal = trade('23', 'exp');
	const fed = feedstocks();
	const oil = trade('15', 'exp');
	const steps: (Step | null)[] = [
		seedAndFertilizer('seed-soy', 'soybean'),
		production('soybeans', 'soybeans', 'acres', '?ag=soybeans', 'are grown', 'them'),
		freight(
			'03',
			'Freight in the group that includes soybeans',
			'Freight records place soybeans in a broad group with other oilseeds, vegetables, fruit, and nuts. The records cannot separate soybeans from the rest, so the flows below are for the whole group.'
		),
		bd
			? {
					stage: 'byproducts',
					title: 'Biodiesel plants',
					text: [
						`The map lists ${bd.features.length} biodiesel plants as of January 2021.${fed?.soy_biodiesel ? ` Biodiesel plants used ${billionLb(fed.soy_biodiesel)} of soybean oil in ${fed.year}, according to the Energy Information Administration.` : ''} The plant list does not name the feedstock of each plant.`
					],
					map: { href: '?ag=soybeans', label: 'Open biodiesel plants over soybean acres' },
					layers: ['biodiesel'],
					limit: 'The plant list is from January 2021 and has not been updated by its publisher.',
					sources: [
						'eia-fuel-plants-2021',
						...(fed?.soy_biodiesel ? ['eia-biofuel-feedstocks'] : [])
					]
				}
			: null,
		ports(
			'12',
			'exp',
			'Where soybeans leave the country',
			'Trade records group soybeans with other oilseeds, seeds for planting, and fodder.'
		),
		meal && oil
			? {
					stage: 'distribution',
					title: 'Meal and oil',
					text: [
						`Trade records list soybean meal under animal feed and milling residues, and soybean oil under fats and oils. Exports in ${meal.year} came to ${fmtUSD(meal.total)} of animal feed and milling residues and ${fmtUSD(oil.total)} of fats and oils. Both groups include products from other crops and from animals.`
					],
					tables: [
						{ title: `Largest ports for feed and residues, ${meal.year}`, rows: usd(meal.ports) }
					],
					map: { href: '?ag=off&tr=23&td=e', label: 'Open feed exports by port' },
					kind: 'trade',
					sources: ['census-port-trade']
				}
			: null
	];
	return {
		id: 'soybeans',
		name: 'Soybeans',
		summary: 'From seed to county acres, freight, biodiesel plants, and export ports.',
		intro:
			'Soybeans are grown across the Midwest and the lower Mississippi valley. The beans are exported whole or crushed into meal and oil. This page follows them through the stages that the map can show today.',
		steps: steps.filter((s): s is Step => !!s),
		missing: [
			{
				stage: 'aggregation',
				text: 'Grain elevators and river terminals, where soybeans are bought and loaded.'
			},
			{ stage: 'transformation', text: 'Crushing plants and oil refineries.' }
		]
	};
}

function hogs(): Draft {
	const farms = series('hogs-farms');
	const share = series('hogs-share');
	const cr4 = series('cr4-hogs');
	const p = permits('swine');
	const plants = data<{ latest: string; slaughter: number; kills: Record<string, number> }>(
		'fsis-summary.json'
	);
	const asOf = plants?.latest
		? new Date(`${plants.latest}T12:00:00Z`).toLocaleDateString('en-US', {
				month: 'long',
				year: 'numeric',
				timeZone: 'UTC'
			})
		: '';
	const prod = production('hogs', 'hogs and pigs', 'head', '?ag=hogs', 'are raised', 'them');
	if (prod && farms && share)
		prod.text.push(
			`${int(farms.first)} farms had hogs in ${farms.firstWhen} and ${int(farms.last)} in ${farms.lastWhen}. Farms with 5,000 or more head held ${share.first}% of all hogs in ${share.firstWhen} and ${share.last}% in ${share.lastWhen}.`
		);
	const steps: (Step | null)[] = [
		prod,
		p && p.length
			? {
					stage: 'production',
					title: 'Hog operations on state records',
					text: [
						`State records place individual hog operations on the map in ${p.length} states so far: ${p.map(([st, n]) => `${int(n)} in ${st}`).join(', ')}.`
					],
					// a fifty-mile view centered on Duplin County, the county with the most hogs in the 2022 census
					map: {
						href: '?ag=hogs&near=34.9500,-77.9300&label=Duplin%20County%2C%20North%20Carolina',
						label: 'Open the fifty miles around Duplin County, North Carolina'
					},
					limit:
						'Each state decides which operations it records and what it publishes, so the states are not comparable with each other. Iowa lists every operation above a size threshold and counts capacity in animal units. Other states are not on the map yet.',
					sources: ['state-animal-permits']
				}
			: null,
		markets('Swine', 'swine', 'hogs'),
		freight(
			'01',
			'How live animals move between regions',
			'Freight records group hogs with cattle, poultry, other live animals, and live fish.'
		),
		cr4
			? {
					stage: 'transformation',
					title: 'Slaughter and packing',
					text: [
						`The four largest packers slaughtered ${cr4.first}% of hogs in ${cr4.firstWhen} and ${cr4.last}% in ${cr4.lastWhen}, by head, according to the USDA program that regulates packers.`,
						...(plants?.kills.Hogs
							? [
									`${int(plants.kills.Hogs)} federally inspected plants slaughter hogs, out of ${int(plants.slaughter)} that slaughter any animal, in the USDA directory as of ${asOf}. The directory does not say how many animals each plant handles.`
								]
							: [
									'The federally inspected plants themselves are waiting on a data file and are not on the map yet.'
								])
					],
					map: plants?.kills.Hogs
						? { href: '?ag=hogs', label: 'Open plants over hog counties' }
						: undefined,
					layers: ['fsis'],
					limit:
						'The share is national. It does not describe how many buyers operate in any one region.',
					sources: [
						'usda-psd-annual-report-2020',
						'ers-eib-256',
						...(plants?.kills.Hogs ? ['fsis-mpi'] : [])
					]
				}
			: null,
		ports(
			'02',
			'exp',
			'Where meat leaves the country',
			'Trade records at this level group pork with beef, poultry, and other meat.'
		)
	];
	return {
		id: 'hogs',
		name: 'Hogs',
		summary:
			'From county inventories and barns on state records to freight, packers, and export ports.',
		intro: `${largestStates('hogs', 'hogs')} This page follows hogs through the stages that the map can show today.`,
		steps: steps.filter((s): s is Step => !!s),
		missing: [
			{ stage: 'inputs', text: 'Feed mills, and the corn and soybean meal that they buy.' },
			{ stage: 'byproducts', text: 'Rendering plants, and hide and casing processors.' }
		]
	};
}

/** Meat exports and imports in one step, each with its ports and countries. */
function meatTrade(): Step | null {
	const out = trade('02', 'exp');
	const into = trade('02', 'imp');
	if (!out || !into) return null;
	return {
		stage: 'distribution',
		title: 'Meat across the border',
		text: [
			'Trade records at this level group beef with pork, poultry, and other meat.',
			`${fmtUSD(out.total)} of meat was exported in ${out.year} and ${fmtUSD(into.total)} was imported.`
		],
		tables: [
			{ title: `Largest export ports, ${out.year}`, rows: usd(out.ports) },
			{ title: 'Largest countries of destination', rows: usd(out.countries) },
			{ title: `Largest import ports, ${into.year}`, rows: usd(into.ports) },
			{ title: 'Largest countries of origin', rows: usd(into.countries) }
		],
		map: { href: '?ag=off&tr=02&td=e', label: 'Open the port map' },
		limit: out.notice,
		kind: 'trade',
		sources: ['census-port-trade']
	};
}

function cattle(): Draft {
	const feedFarms = series('feedlots-farms');
	const feedShare = series('feedlots-share');
	const steers = series('cr4-steers');
	const cows = series('cr4-cows');
	const p = permits('cattle');
	const plants = data<{ latest: string; slaughter: number; kills: Record<string, number> }>(
		'fsis-summary.json'
	);
	const fed = production(
		'cattle_on_feed',
		'cattle on feed',
		'head',
		'?ag=cattle_on_feed',
		'are fed',
		'them'
	);
	if (fed) {
		fed.title = 'Feedlots';
		// A third of the counties are withheld for cattle on feed, so the national row leads.
		const national = nationalAnimals('feedlots-farms');
		const a = ag('cattle_on_feed');
		if (national && a)
			fed.text = [
				`The ${national.year} Census of Agriculture counted ${millions(national.n)} cattle on feed. County figures are published for ${millions(a.total)} of them, in ${int(a.counties)} counties; ${int(a.withheld)} more counties are withheld.`
			];
		if (feedFarms && feedShare)
			fed.text.push(
				`${int(feedFarms.first)} farms had cattle on feed in ${feedFarms.firstWhen} and ${int(feedFarms.last)} in ${feedFarms.lastWhen}. Farms with 2,500 or more head on feed held ${feedShare.first}% of them in ${feedShare.firstWhen} and ${feedShare.last}% in ${feedShare.lastWhen}.`
			);
	}
	const steps: (Step | null)[] = [
		production('cattle', 'cattle and calves', 'head', '?ag=cattle', 'are raised', 'them'),
		fed,
		p && p.length
			? {
					stage: 'production',
					title: 'Feeding operations on state records',
					text: [
						`State records place individual cattle feeding operations on the map in ${p.length} states so far: ${p.map(([st, n]) => `${int(n)} in ${st}`).join(', ')}. Dairies are counted apart.`
					],
					map: { href: '?ag=cattle_on_feed', label: 'Open operations over cattle on feed' },
					limit:
						'Each state decides which operations it records and how it counts them, so the states are not comparable with each other.',
					sources: ['state-animal-permits']
				}
			: null,
		markets('Cattle', 'cattle', 'cattle'),
		freight(
			'01',
			'How live animals move between regions',
			'Freight records group cattle with hogs, poultry, other live animals, and live fish.'
		),
		steers && plants?.kills.Cattle
			? {
					stage: 'transformation',
					title: 'Slaughter and packing',
					text: [
						`${int(plants.kills.Cattle)} federally inspected plants slaughter cattle, out of ${int(plants.slaughter)} that slaughter any animal. The directory does not say how many animals each plant handles.`,
						`The four largest packers slaughtered ${steers.first}% of steers and heifers in ${steers.firstWhen} and ${steers.last}% in ${steers.lastWhen}, by head, according to the USDA program that regulates packers.${cows ? ` For cows and bulls the share was ${cows.first}% in ${cows.firstWhen} and ${cows.last}% in ${cows.lastWhen}.` : ''}`
					],
					map: { href: '?ag=cattle', label: 'Open plants over cattle counties' },
					layers: ['fsis'],
					limit:
						'The shares are national. They do not describe how many buyers operate in any one region.',
					sources: ['fsis-mpi', 'usda-psd-annual-report-2020', 'ers-eib-256']
				}
			: null,
		freight(
			'05',
			'How meat moves between regions',
			'Freight records group beef with pork, poultry, fish, and seafood.'
		),
		meatTrade(),
		ports(
			'41',
			'exp',
			'Hides',
			'Trade records list raw hides and skins of cattle, sheep, and other animals together.',
			'byproducts'
		)
	];
	return {
		id: 'cattle',
		name: 'Cattle',
		summary: 'From county herds and feedlots to packers, meat ports, and hides.',
		intro: `${largestStates('cattle', 'cattle and calves')} This page follows cattle through the stages that the map can show today.`,
		steps: steps.filter((s): s is Step => !!s),
		missing: [
			{
				stage: 'inputs',
				text: 'Feed mills, and the corn, hay, and distillers grains that feedlots buy.'
			},

			{
				stage: 'byproducts',
				text: 'Rendering plants, tanneries, and makers of gelatin and other products from hides and bones.'
			}
		]
	};
}

type Props = Record<string, string | number | undefined>;
/** The records of one point layer, read from the file that its map tiles are built from. */
function sites(file: string): Props[] | null {
	const f = read<{ features: { properties: Props }[] }>(`data/processed/geojson/${file}.geojson`);
	return f ? f.features.map((x) => x.properties) : null;
}
type CoverageFile = {
	states: [string, string][];
	layers: { id: string; covered?: string[]; left: Record<string, number> }[];
	figures: { id: string; year: number; national?: number }[];
};
const coverage = () => data<CoverageFile>('coverage.json');
const stateName = (usps: string) => coverage()?.states.find((s) => s[0] === usps)?.[1] ?? usps;
const stateCount = (rows: Props[]) => new Set(rows.map((r) => r.state).filter(Boolean)).size;
/** The states with the most records, as table rows. */
function topStates(rows: Props[], n = 5): [string, string][] {
	const by: Record<string, number> = {};
	for (const r of rows) if (r.state) by[String(r.state)] = (by[String(r.state)] ?? 0) + 1;
	return Object.entries(by)
		.sort((a, b) => b[1] - a[1])
		.slice(0, n)
		.map(([st, k]) => [stateName(st), int(k)]);
}
/** USDA's national figure for a census item, which the county figures add up to less than. */
function nationalFigure(id: string) {
	const f = coverage()?.figures.find((x) => x.id === id);
	return f?.national ? { year: f.year, n: f.national } : null;
}
const billions = (n: number) => `${(n / 1e9).toFixed(1)} billion`;
const listOf = (names: string[]) =>
	names.length < 3
		? names.join(' and ')
		: `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
type PlantSummary = {
	latest: string;
	slaughter: number;
	kills: Record<string, number>;
	makes: Record<string, number>;
};
const plantSummary = () => data<PlantSummary>('fsis-summary.json');
const directoryDate = (p: PlantSummary | null) =>
	p?.latest
		? new Date(`${p.latest}T12:00:00Z`).toLocaleDateString('en-US', {
				month: 'long',
				year: 'numeric',
				timeZone: 'UTC'
			})
		: '';

/** Livestock markets that handle one kind of animal, from the USDA list of approved markets. */
function markets(handles: string, noun: string, agId: string): Step | null {
	const all = sites('livestock_markets');
	const rows = all?.filter((r) => String(r.handles ?? '').includes(handles));
	if (!all || !rows?.length) return null;
	return {
		stage: 'aggregation',
		title: 'Livestock markets',
		text: [
			`${int(rows.length)} of the ${int(all.length)} livestock markets on the map handle ${noun}, in ${stateCount(rows)} states. USDA approved each one to receive animals that move between states.`
		],
		tables: [{ title: 'States with the most of these markets', rows: topStates(rows) }],
		map: { href: `?ag=${agId}`, label: 'Open livestock markets on the map' },
		layers: ['markets'],
		limit:
			'A market that handles only animals from its own state can operate without this approval. Each market is drawn at the center of its city.',
		sources: ['aphis-livestock-markets']
	};
}

/** Farm digesters that make pipeline gas or vehicle fuel, for one kind of farm. */
function farmGas(farm: string, noun: string, agId: string): Step | null {
	const rows = sites('farm_gas')?.filter((r) => String(r.farm ?? '').startsWith(farm));
	if (!rows?.length) return null;
	const running = rows.filter((r) => r.status === 'Operational');
	const building = rows.length - running.length;
	return {
		stage: 'byproducts',
		title: 'Gas from manure',
		text: [
			`${int(running.length)} gas projects on ${noun} were operating on ${rows[0].asof}${building ? `, and ${int(building)} more were under construction` : ''}, according to a database that Argonne National Laboratory keeps. Each project collects gas from manure and upgrades it for a pipeline or for vehicle fuel.`
		],
		tables: [{ title: 'States with the most projects', rows: topStates(rows) }],
		map: { href: `?ag=${agId}`, label: 'Open farm gas projects on the map' },
		layers: ['farmgas'],
		limit:
			'A digester that only makes electricity or heat on the farm is not in the database. Each project is drawn at the center of its county.',
		sources: ['anl-rng-database']
	};
}

/** Hatcheries of one kind of bird, from the state directories of the National Poultry Improvement Plan. */
function hatcheries(kind: string, noun: string, agId: string): Step | null {
	const rows = sites('hatcheries')?.filter((r) => String(r.birds ?? '').includes(kind));
	if (!rows?.length) return null;
	const sized = rows.filter((r) => Number(r.capacity) > 0);
	const eggs = sized.reduce((a, r) => a + Number(r.capacity), 0);
	const c = coverage();
	const covered = c?.layers.find((l) => l.id === 'hatcheries')?.covered;
	const absent =
		c && covered
			? c.states.filter(([u]) => u !== 'DC' && !covered.includes(u)).map(([, name]) => name)
			: [];
	return {
		stage: 'inputs',
		title: 'Hatcheries',
		text: [
			`${int(rows.length)} hatcheries of ${noun} are on the map, in ${stateCount(rows)} states. They come from the state directories of the National Poultry Improvement Plan, a voluntary federal program.`,
			...(sized.length
				? [
						`${int(sized.length)} of them list a hatching egg capacity, and those capacities add up to ${millions(eggs)} eggs.`
					]
				: [])
		],
		tables: [{ title: 'States with the most of these hatcheries', rows: topStates(rows) }],
		map: { href: `?ag=${agId}`, label: 'Open hatcheries on the map' },
		layers: ['hatcheries'],
		limit: `A hatchery outside the plan is not listed${absent.length ? `, and the map has no directory for ${listOf(absent)}` : ''}. Each hatchery is drawn at the center of its ZIP code area.`,
		sources: ['npip-directory']
	};
}

/** Exports and imports of one trade group in a single step. */
function bothWays(goods: string, title: string, lead: string): Step | null {
	const out = trade(goods, 'exp');
	const into = trade(goods, 'imp');
	if (!out || !into) return null;
	return {
		stage: 'distribution',
		title,
		text: [
			lead,
			`${fmtUSD(out.total)} of goods in this group were exported in ${out.year} and ${fmtUSD(into.total)} were imported.`
		],
		tables: [
			{ title: `Largest export ports, ${out.year}`, rows: usd(out.ports) },
			{ title: 'Largest countries of destination', rows: usd(out.countries) },
			{ title: `Largest import ports, ${into.year}`, rows: usd(into.ports) },
			{ title: 'Largest countries of origin', rows: usd(into.countries) }
		],
		map: { href: `?ag=off&tr=${goods}&td=e`, label: 'Open the port map' },
		limit: out.notice,
		kind: 'trade',
		sources: ['census-port-trade']
	};
}

function chicken(): Draft {
	const a = ag('broilers');
	const nat = nationalFigure('broilers');
	const farms = series('broilers-farms');
	const share = series('broilers-share');
	const cr4 = series('cr4-broilers');
	const plants = plantSummary();
	const dealers = sites('poultry_dealers');
	const steps: (Step | null)[] = [
		hatcheries('Meat-type chickens', 'meat-type chickens', 'broilers'),
		a
			? {
					stage: 'production',
					title: 'Where broilers are raised',
					text: [
						nat
							? `The ${a.year} Census of Agriculture counted ${billions(nat.n)} broiler chickens sold in the year. County figures are published for ${billions(a.total)} of them, in ${int(a.counties)} counties; ${int(a.withheld)} more counties are withheld.`
							: `County figures in the ${a.year} Census of Agriculture add up to ${billions(a.total)} broiler chickens sold in the year, in ${int(a.counties)} counties.`,
						...(farms && share
							? [
									`${int(farms.first)} farms sold broilers in ${farms.firstWhen} and ${int(farms.last)} in ${farms.lastWhen}. Farms that sold 500,000 or more a year accounted for ${share.first}% of all broilers sold in ${share.firstWhen} and ${share.last}% in ${share.lastWhen}.`
								]
							: [])
					],
					tables: [
						{
							title: `Largest counties, ${a.year}`,
							rows: a.top.map((r): [string, string] => [r.name, `${int(r.v)} sold`])
						}
					],
					map: { href: '?ag=broilers', label: 'Open the county map' },
					kind: 'ag',
					sources: ['nass-census-of-agriculture']
				}
			: null,
		dealers?.length
			? {
					stage: 'aggregation',
					title: 'Live poultry dealers',
					text: [
						`${int(dealers.length)} live poultry dealers are on the national list that USDA keeps under the Packers and Stockyards Act, in ${stateCount(dealers)} states. A live poultry dealer is a company that buys live birds for slaughter or contracts with farmers to raise them.`
					],
					tables: [{ title: 'States with the most dealers', rows: topStates(dealers) }],
					map: { href: '?ag=broilers', label: 'Open poultry dealers over broiler counties' },
					layers: ['poultrydealers'],
					limit:
						'The list gives a ZIP code, which is often that of an office, and each dealer is drawn at the center of that ZIP code area. It does not link a dealer to the farms under contract.',
					sources: ['ams-packers-stockyards']
				}
			: null,
		freight(
			'01',
			'How live animals move between regions',
			'Freight records group poultry with cattle, hogs, other live animals, and live fish.'
		),
		plants?.kills.Chickens
			? {
					stage: 'transformation',
					title: 'Slaughter and processing',
					text: [
						`${int(plants.kills.Chickens)} federally inspected plants slaughter chickens, out of ${int(plants.slaughter)} that slaughter any animal, in the USDA directory as of ${directoryDate(plants)}. The directory does not say how many birds each plant handles.`,
						...(cr4
							? [
									`The four largest processors handled ${cr4.first}% of broilers in ${cr4.firstWhen} and ${cr4.last}% in ${cr4.lastWhen}, by live weight, according to the USDA program that regulates packers.`
								]
							: [])
					],
					map: { href: '?ag=broilers', label: 'Open plants over broiler counties' },
					layers: ['fsis'],
					limit:
						'The share is national. It does not describe how many buyers operate in any one region.',
					sources: ['fsis-mpi', ...(cr4 ? ['usda-psd-annual-report-2020', 'ers-eib-256'] : [])]
				}
			: null,
		freight(
			'05',
			'How meat moves between regions',
			'Freight records group chicken with beef, pork, fish, and seafood.'
		),
		ports(
			'02',
			'exp',
			'Where meat leaves the country',
			'Trade records at this level group chicken with beef, pork, and other meat.'
		)
	];
	return {
		id: 'chicken',
		name: 'Chicken',
		summary: 'From hatcheries and broiler counties to poultry dealers, plants, and export ports.',
		intro: `${largestStates('broilers', 'broilers sold', billions)} This page follows chicken through the stages that the map can show today.`,
		steps: steps.filter((s): s is Step => !!s),
		missing: [
			{ stage: 'inputs', text: 'Feed mills, and the corn and soybean meal that they buy.' },
			{
				stage: 'production',
				text: 'Individual broiler farms. The census counts them by county and publishes no farm locations.'
			},
			{ stage: 'byproducts', text: 'Rendering plants, and the plants that process feathers.' }
		]
	};
}

function eggs(): Draft {
	const a = ag('layers');
	const nat = nationalFigure('layers');
	const plants = plantSummary();
	const made = plants?.makes?.['Egg products'];
	const steps: (Step | null)[] = [
		hatcheries('Egg-type chickens', 'egg-type chickens', 'layers'),
		a
			? {
					stage: 'production',
					title: 'Where laying hens are kept',
					text: [
						nat
							? `The ${a.year} Census of Agriculture counted ${millions(nat.n)} laying hens. County figures are published for ${millions(a.total)} of them, in ${int(a.counties)} counties; ${int(a.withheld)} more counties are withheld.`
							: `County figures in the ${a.year} Census of Agriculture add up to ${millions(a.total)} laying hens, in ${int(a.counties)} counties.`
					],
					tables: [
						{
							title: `Largest counties with a published figure, ${a.year}`,
							rows: a.top.map((r): [string, string] => [r.name, `${int(r.v)} hens`])
						}
					],
					map: { href: '?ag=layers', label: 'Open the county map' },
					limit: nat
						? `The published counties hold ${Math.round((a.total / nat.n) * 100)}% of the national count, so the county map leaves out a large part of the flock.`
						: undefined,
					kind: 'ag',
					sources: ['nass-census-of-agriculture']
				}
			: null,
		made
			? {
					stage: 'transformation',
					title: 'Egg products plants',
					text: [
						`${int(made)} plants in the USDA directory make egg products, as of ${directoryDate(plants)}.`
					],
					layers: [],
					limit:
						'The directory covers plants that make egg products under federal inspection. It does not list the plants that wash, grade, and pack eggs in the shell, and the map cannot yet show the egg products plants apart from other plants.',
					sources: ['fsis-mpi']
				}
			: null,
		bothWays(
			'04',
			'Eggs and dairy products across the border',
			'Trade records at this level group eggs with milk, cheese, butter, and honey.'
		)
	];
	return {
		id: 'eggs',
		name: 'Eggs',
		summary: 'From hatcheries and laying hen counties to egg products plants and ports.',
		intro: `${largestStates('layers', 'laying hens')} This page follows eggs through the stages that the map can show today.`,
		steps: steps.filter((s): s is Step => !!s),
		missing: [
			{ stage: 'inputs', text: 'Feed mills, and the corn and soybean meal that they buy.' },
			{
				stage: 'transformation',
				text: 'Plants that wash, grade, and pack eggs in the shell.'
			},
			{
				stage: 'distribution',
				text: 'Shipments of eggs. Freight records place eggs in one group with animal feed and raw animal products, so the map cannot show them apart.'
			}
		]
	};
}

function milk(): Draft {
	const farms = series('dairy-farms');
	const share = series('dairy-share');
	const p = permits('dairy');
	const stations = sites('milk_stations');
	const plants = sites('milk_plants');
	const left = coverage()?.layers.find((l) => l.id === 'milkplants')?.left['no city match'];
	const prod = production('dairy_cows', 'milk cows', 'head', '?ag=dairy_cows', 'are kept', 'them');
	if (prod && farms && share)
		prod.text.push(
			`${int(farms.first)} farms had milk cows in ${farms.firstWhen} and ${int(farms.last)} in ${farms.lastWhen}. Farms with 1,000 or more cows held ${share.first}% of all milk cows in ${share.firstWhen} and ${share.last}% in ${share.lastWhen}.`
		);
	const products: Record<string, number> = {};
	for (const r of plants ?? [])
		for (const name of String(r.products ?? '').split('; '))
			if (name) products[name] = (products[name] ?? 0) + 1;
	const steps: (Step | null)[] = [
		prod,
		p && p.length
			? {
					stage: 'production',
					title: 'Dairies on state records',
					text: [
						`State records place individual dairies on the map in ${p.length} states so far: ${p.map(([st, n]) => `${int(n)} in ${st}`).join(', ')}.`
					],
					map: { href: '?ag=dairy_cows', label: 'Open operations over milk cow counties' },
					limit:
						'Each state decides which operations it records and how it counts them, so the states are not comparable with each other.',
					sources: ['state-animal-permits']
				}
			: null,
		farmGas('Dairy', 'dairy farms', 'dairy_cows'),
		stations?.length
			? {
					stage: 'aggregation',
					title: 'Milk receiving and transfer stations',
					text: [
						`${int(stations.length)} milk receiving and transfer stations are on the Interstate Milk Shippers list of ${stations[0].asof}, in ${stateCount(stations)} states.`,
						'The same list names the farm groups and single farms that ship raw milk. It gives each group the address of its cooperative, so the map does not draw them.'
					],
					tables: [{ title: 'States with the most stations', rows: topStates(stations) }],
					map: { href: '?ag=dairy_cows', label: 'Open milk stations over milk cow counties' },
					layers: ['milkstations'],
					limit: 'Each station is drawn at the center of its city.',
					sources: ['fda-ims-list']
				}
			: null,
		plants?.length
			? {
					stage: 'transformation',
					title: 'Milk plants',
					text: [
						`${int(plants.length)} milk plants from the same list are on the map, in ${stateCount(plants)} states. The list names the products that each plant is rated to ship under the Grade A milk program.`
					],
					tables: [
						{
							title: 'Plants by product on their rating',
							rows: Object.entries(products)
								.sort((x, y) => y[1] - x[1])
								.slice(0, 6)
								.map(([name, k]): [string, string] => [name, int(k)])
						},
						{ title: 'States with the most plants', rows: topStates(plants) }
					],
					map: { href: '?ag=dairy_cows', label: 'Open milk plants over milk cow counties' },
					layers: ['milkplants'],
					limit: `A plant outside that program is not on the list.${left ? ` ${int(left)} listed plants are missing from the map because their city is not in the Census files.` : ''} Each plant is drawn at the center of its city.`,
					sources: ['fda-ims-list']
				}
			: null,
		bothWays(
			'04',
			'Dairy products across the border',
			'Trade records at this level group milk, cheese, and butter with eggs and honey.'
		)
	];
	return {
		id: 'milk',
		name: 'Milk',
		summary: 'From milk cow counties and dairies to stations, milk plants, and ports.',
		intro: `${largestStates('dairy_cows', 'milk cows')} This page follows milk through the stages that the map can show today.`,
		steps: steps.filter((s): s is Step => !!s),
		missing: [
			{
				stage: 'inputs',
				text: 'Feed mills, and the hay, corn, and soybean meal that dairies buy.'
			},
			{ stage: 'transformation', text: 'Plants outside the Grade A milk program.' },
			{
				stage: 'distribution',
				text: 'Shipments of milk and dairy products. Freight records place them in a broad group of prepared foods, so the map cannot show them apart.'
			}
		]
	};
}

export const TRACE_IDS = ['corn', 'soybeans', 'hogs', 'cattle', 'chicken', 'eggs', 'milk'];
export function buildTrace(id: string): Trace | null {
	const t =
		id === 'corn'
			? corn()
			: id === 'soybeans'
				? soybeans()
				: id === 'hogs'
					? hogs()
					: id === 'cattle'
						? cattle()
						: id === 'chicken'
							? chicken()
							: id === 'eggs'
								? eggs()
								: id === 'milk'
									? milk()
									: null;
	if (!t) return null;
	// each shared limit appears once, in the order its kind of figure first appears
	const kinds = [
		...new Set(t.steps.map((s) => s.kind).filter((k) => !!k))
	] as (keyof typeof READING)[];
	return { ...t, reading: kinds.map((k) => READING[k]) };
}
export const traceList = () =>
	TRACE_IDS.map((id) => buildTrace(id)!).map(({ id, name, summary, steps }) => ({
		id,
		name,
		summary,
		stages: [...new Set(steps.map((s) => s.stage))]
	}));
