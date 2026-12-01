// GeoJSON -> PMTiles with tippecanoe. Each entry becomes one file in static/tiles/.
import { execFileSync } from 'node:child_process';
import { existsSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { GEOJSON, TILES, ensureDir, ROOT } from './lib.mjs';

const only = process.argv.slice(2);

const JOBS = [
	{
		name: 'boundaries',
		layers: {
			counties: 'counties_5m.geojson',
			states: 'states_5m.geojson'
		},
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=10',
			'--simplification=8',
			'--detect-shared-borders',
			'--coalesce-densest-as-needed',
			'--no-tile-size-limit'
		]
	},
	{
		name: 'fsis',
		layers: { fsis: 'fsis_establishments.geojson', fsisinactive: 'fsis_inactive.geojson' },
		// Tiles carry only what the map draws; the detail panel reads the rest from the cell files.
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=12',
			'-r1',
			'--no-feature-limit',
			'--no-tile-size-limit',
			'--include=id',
			'--include=name',
			'--include=est',
			'--include=slaughter',
			'--include=year'
		]
	},
	{
		// ethanol: one point per plant per year (2014 onward); biodiesel: the January 2021 list
		name: 'fuel',
		layers: { ethanol: 'ethanol_by_year.geojson', biodiesel: 'biodiesel_plants.geojson' },
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=12',
			'-r1',
			'--no-feature-limit',
			'--no-tile-size-limit'
		]
	},
	{
		name: 'permits',
		layers: { permits: 'animal_permits.geojson' },
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=12',
			'-r1',
			'--no-feature-limit',
			'--no-tile-size-limit',
			'--include=id',
			'--include=name',
			'--include=kind',
			'--include=head',
			'--include=st'
		]
	},
	{
		// About 247,000 stores. Tiles carry only what the map draws; the detail panel reads the rest
		// from the cell files. Wide views thin the densest areas so tiles stay small.
		name: 'snap',
		layers: { snap: 'snap_retailers.geojson' },
		args: [
			'--minimum-zoom=3',
			'--maximum-zoom=12',
			'--drop-densest-as-needed',
			'--extend-zooms-if-still-dropping',
			'--maximum-tile-bytes=400000',
			'--include=id',
			'--include=name',
			'--include=type'
		]
	},
	{
		// Farmers markets and food hubs from the USDA Local Food Directories.
		name: 'localfood',
		layers: {
			farmersmarkets: 'farmers_markets.geojson',
			foodhubs: 'food_hubs.geojson',
			farmdirect: 'farm_direct.geojson'
		},
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=12',
			'-r1',
			'--no-feature-limit',
			'--no-tile-size-limit',
			'--include=id',
			'--include=name',
			'--include=type'
		]
	},
	{
		// One point per recalling firm per year. The detail panel reads the events from the cell files.
		name: 'recalls',
		layers: { recalls: 'fda_recalls.geojson' },
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=11',
			'-r1',
			'--no-feature-limit',
			'--no-tile-size-limit',
			'--include=id',
			'--include=name',
			'--include=year',
			'--include=cls',
			'--include=events'
		]
	},
	// Layers built from lists with no coordinates. Points sit at ZIP code, city, or county centers.
	{
		name: 'usdamarkets',
		layers: {
			markets: 'livestock_markets.geojson',
			packers: 'bonded_packers.geojson',
			poultrydealers: 'poultry_dealers.geojson'
		},
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=12',
			'-r1',
			'--no-feature-limit',
			'--no-tile-size-limit',
			'--include=id',
			'--include=name'
		]
	},
	{
		name: 'fdashippers',
		layers: {
			milkplants: 'milk_plants.geojson',
			milkstations: 'milk_stations.geojson',
			shellstock: 'shellstock_shippers.geojson',
			shuckers: 'shellfish_packers.geojson',
			reshippers: 'shellfish_reshippers.geojson'
		},
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=12',
			'-r1',
			'--no-feature-limit',
			'--no-tile-size-limit',
			'--include=id',
			'--include=name'
		]
	},
	{
		name: 'hatcheries',
		layers: { hatcheries: 'hatcheries.geojson' },
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=12',
			'-r1',
			'--no-feature-limit',
			'--no-tile-size-limit',
			'--include=id',
			'--include=name'
		]
	},
	{
		name: 'farmgas',
		layers: { farmgas: 'farm_gas.geojson' },
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=12',
			'-r1',
			'--no-feature-limit',
			'--no-tile-size-limit',
			'--include=id',
			'--include=name'
		]
	},
	{
		// The 132 freight regions of the Freight Analysis Framework, for the flow view.
		name: 'faf',
		layers: { zones: 'faf_zones.geojson' },
		args: [
			'--minimum-zoom=2',
			'--maximum-zoom=8',
			'--simplification=10',
			'--detect-shared-borders',
			'--no-tile-size-limit'
		]
	}
];

ensureDir(TILES);
for (const job of JOBS) {
	if (only.length && !only.includes(job.name)) continue;
	const inputs = Object.entries(job.layers).map(([layer, file]) => {
		const p = path.join(GEOJSON, file);
		if (!existsSync(p)) return null;
		return `--named-layer=${layer}:${p}`;
	});
	if (inputs.some((x) => x === null)) {
		console.log(`  skip ${job.name}: input GeoJSON missing`);
		continue;
	}
	const out = path.join(TILES, `${job.name}.pmtiles`);
	execFileSync('tippecanoe', ['-o', out, '--force', '--quiet', ...job.args, ...inputs], {
		stdio: 'inherit'
	});
	console.log(`  wrote ${path.relative(ROOT, out)}  (${(statSync(out).size / 1e6).toFixed(1)} MB)`);
}

// The site reads this small file to learn which tile sets and layers exist, so a layer appears on
// the map as soon as its tiles are built.
const manifest = { built: new Date().toISOString().slice(0, 10), tilesets: {} };
for (const job of JOBS) {
	const out = path.join(TILES, `${job.name}.pmtiles`);
	if (existsSync(out))
		manifest.tilesets[job.name] = { layers: Object.keys(job.layers), bytes: statSync(out).size };
}
manifest.estIndex = existsSync(path.join(ROOT, 'static/data/est-index.json'));
ensureDir(path.join(ROOT, 'static/data'));
writeFileSync(path.join(ROOT, 'static/data/manifest.json'), JSON.stringify(manifest));
console.log('  wrote static/data/manifest.json', JSON.stringify(manifest.tilesets));
