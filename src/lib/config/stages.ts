/**
 * The organizing frame of the map: eight stages of the agricultural bioeconomy.
 * Stage is the color, commodity is the filter, time is the slider.
 * Colors are chosen to separate on a dark basemap and to keep contrast for text labels.
 */
export type StageId =
	| 'inputs'
	| 'production'
	| 'aggregation'
	| 'transformation'
	| 'byproducts'
	| 'distribution'
	| 'enduse'
	| 'people';

export interface Stage {
	id: StageId;
	order: number;
	name: string;
	short: string;
	color: string;
	description: string;
	examples: string[];
}

export const STAGES: Stage[] = [
	{
		id: 'inputs',
		order: 1,
		name: 'Inputs',
		short: 'Inputs',
		color: '#2dd4bf',
		description: 'What goes in before anything is grown or raised.',
		examples: [
			'Hatcheries',
			'Feed mills',
			'Seed conditioners',
			'Ammonia and fertilizer plants',
			'Veterinary biologics'
		]
	},
	{
		id: 'production',
		order: 2,
		name: 'Production',
		short: 'Farms',
		color: '#a3e635',
		description: 'Where animals are raised and crops are grown.',
		examples: [
			'Livestock by county',
			'Permitted animal operations',
			'Poultry barns',
			'Aquaculture leases',
			'Cropland'
		]
	},
	{
		id: 'aggregation',
		order: 3,
		name: 'Aggregation',
		short: 'Markets',
		color: '#fbbf24',
		description: 'Where farm output is gathered, sold, and stored.',
		examples: ['Livestock auctions', 'Grain elevators', 'Cotton gins', 'Cold storage']
	},
	{
		id: 'transformation',
		order: 4,
		name: 'Transformation',
		short: 'Plants',
		color: '#f87171',
		description: 'Where animals and crops become products.',
		examples: [
			'Slaughter and processing',
			'Dairy plants',
			'Flour mills',
			'Soybean crushers',
			'Corn wet mills',
			'Sugar'
		]
	},
	{
		id: 'byproducts',
		order: 5,
		name: 'Byproducts and industry',
		short: 'Byproducts',
		color: '#c084fc',
		description: 'Where the rest of the animal or crop goes.',
		examples: [
			'Rendering',
			'Hides and wool',
			'Gelatin and heparin',
			'Pet food',
			'Ethanol and biodiesel',
			'Manure digesters',
			'Composting',
			'Landfills'
		]
	},
	{
		id: 'distribution',
		order: 6,
		name: 'Distribution and trade',
		short: 'Trade',
		color: '#60a5fa',
		description: 'How products move between regions and across borders.',
		examples: ['Freight flows', 'Ports of entry', 'Imports by country', 'Exports', 'Wholesalers']
	},
	{
		id: 'enduse',
		order: 7,
		name: 'End uses',
		short: 'End uses',
		color: '#f472b6',
		description: 'Where products reach people, animals, and institutions.',
		examples: [
			'Grocery and SNAP retail',
			'Schools',
			'Restaurants',
			'Food banks',
			'Research facilities',
			'Zoos'
		]
	},
	{
		id: 'people',
		order: 8,
		name: 'People and governance',
		short: 'People',
		color: '#e7e5e4',
		description: 'Who works in the system and who oversees it.',
		examples: [
			'H-2A worksites and housing',
			'Inspection offices and labs',
			'Land-grant universities',
			'Tribal nations'
		]
	}
];

export const STAGE_BY_ID: Record<StageId, Stage> = Object.fromEntries(
	STAGES.map((s) => [s.id, s])
) as Record<StageId, Stage>;
