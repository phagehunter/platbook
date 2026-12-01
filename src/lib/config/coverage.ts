import { dataJSON } from '$lib/data/fetch';

/**
 * What each site layer's source lists, in one line, and a short name for table headings.
 * The counts beside them come from static/data/coverage.json (scripts/70-coverage.py).
 */
export const LAYER_SCOPE: Record<string, { short: string; scope: string }> = {
	hatcheries: {
		short: 'Hatcheries',
		scope: 'Hatcheries that take part in a voluntary federal plan'
	},
	permits: {
		short: 'Feeding operations',
		scope: 'Operations that a state lists in its own records'
	},
	foodhubs: { short: 'Food hubs', scope: 'Food hubs that listed themselves in a USDA directory' },
	markets: {
		short: 'Livestock markets',
		scope: 'Markets that USDA approved to receive animals from other states'
	},
	poultrydealers: {
		short: 'Poultry dealers',
		scope: 'Companies on the national list that buy or contract for live poultry'
	},
	milkstations: {
		short: 'Milk stations',
		scope: 'Stations on the national list of the Grade A milk program'
	},
	shellstock: {
		short: 'Shellfish shippers',
		scope: 'Dealers on the national list that are certified to ship shellfish between states'
	},
	fsis: { short: 'Meat plants', scope: 'Every plant under federal inspection' },
	milkplants: {
		short: 'Milk plants',
		scope: 'Plants on the national list of the Grade A milk program'
	},
	packers: {
		short: 'Bonded packers',
		scope: 'Packers on the national list that hold a bond with USDA'
	},
	shuckers: {
		short: 'Shellfish plants',
		scope: 'Plants on the national list that are certified to ship shellfish between states'
	},
	fsisinactive: {
		short: 'Inactive plants',
		scope: 'Plants that left federal inspection in the latest year on record'
	},
	recalls: {
		short: 'FDA recalls',
		scope: 'Firms that recalled food regulated by FDA in the latest year on record'
	},
	ethanol: { short: 'Ethanol', scope: 'Every plant on the latest yearly federal list' },
	biodiesel: { short: 'Biodiesel', scope: 'Every plant on the federal list of January 2021' },
	farmgas: {
		short: 'Farm gas',
		scope: 'Farm digesters that make pipeline gas or vehicle fuel'
	},
	reshippers: {
		short: 'Shellfish reshippers',
		scope: 'Reshippers on the national list that are certified to ship shellfish between states'
	},
	farmersmarkets: {
		short: 'Farmers markets',
		scope: 'Markets that listed themselves in a USDA directory'
	},
	farmdirect: {
		short: 'Farms selling direct',
		scope: 'Farms that listed themselves in a USDA directory'
	},
	snap: { short: 'SNAP stores', scope: 'Every store authorized to accept SNAP benefits' }
};

export interface LayerCoverage {
	id: string;
	sites: number;
	/** sites by two-letter state code */
	states: Record<string, number>;
	/** records left off the map, by reason */
	left: Record<string, number>;
	year?: number;
	/** set when the source covers only some states: the states it covers */
	covered?: string[];
}
export interface FigureCoverage {
	id: string;
	year: number;
	counties: number;
	withheld: number;
	sum: number;
	national?: number;
}
export interface Coverage {
	built: string;
	counties: number;
	states: [usps: string, name: string][];
	layers: LayerCoverage[];
	figures: FigureCoverage[];
}

export const loadCoverage = () => dataJSON<Coverage>('coverage.json');

/** The fifty states, which is what "of 50 states" counts. */
export const isState = (usps: string) => usps !== 'DC' && usps !== 'PR';
