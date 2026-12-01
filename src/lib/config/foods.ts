/**
 * The foods a reader can follow on the map. Each one plays a trace: the same steps, figures, and
 * wording as its trace page, with the map moving to the view each step describes.
 */
export const FOODS: { trace: string; food: string; from: string }[] = [
	{ trace: 'hogs', food: 'Pork', from: 'hogs' },
	{ trace: 'cattle', food: 'Beef', from: 'cattle' },
	{ trace: 'corn', food: 'Corn', from: 'grain corn' },
	{ trace: 'soybeans', food: 'Soy', from: 'soybeans' },
	{ trace: 'chicken', food: 'Chicken', from: 'broilers' },
	{ trace: 'eggs', food: 'Eggs', from: 'laying hens' },
	{ trace: 'milk', food: 'Milk', from: 'milk cows' }
];
export const FOOD_BY_TRACE = Object.fromEntries(FOODS.map((f) => [f.trace, f]));

export interface WalkStep {
	stage: string;
	title: string;
	text: string;
	/** the map view for this step, written as the query part of a map address */
	view: string | null;
	/** the site layers this step shows; without it, the layers of the step's stage */
	layers?: string[];
}
export interface Walk {
	id: string;
	name: string;
	steps: WalkStep[];
}
