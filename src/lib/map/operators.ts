import { dataJSON } from '$lib/data/fetch';

/** [lon, lat, city, state, capacity in million gallons a year, plant id] */
export type OperatorSite = [number, number, string, string, number, string];

export interface Operators {
	years: number[];
	national: Record<
		string,
		{ plants: number; operators: number; capacity: number; top4: number; top8: number }
	>;
	ops: Record<string, { name: string; sites: Record<string, OperatorSite[]> }>;
	ids: Record<string, string>;
}

/** Ethanol plants grouped by the operator name filed in the federal yearly lists. */
export const loadOperators = () => dataJSON<Operators>('operators-ethanol.json');

export interface OperatorView {
	key: string;
	name: string;
	year: number;
	sites: OperatorSite[];
	capacity: number;
	share: number;
	top4: number;
}

export function operatorView(o: Operators, plantId: string, year: number): OperatorView | null {
	const key = o.ids[plantId];
	const op = key ? o.ops[key] : undefined;
	const nat = o.national[String(year)];
	if (!op || !nat) return null;
	const sites = op.sites[String(year)] ?? [];
	const capacity = sites.reduce((a, s) => a + s[4], 0);
	return {
		key,
		name: op.name,
		year,
		sites,
		capacity,
		share: nat.capacity ? capacity / nat.capacity : 0,
		top4: nat.top4
	};
}
