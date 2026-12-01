import { error } from '@sveltejs/kit';
import { buildTrace, TRACE_IDS } from '$lib/server/trace';
import type { EntryGenerator, PageServerLoad } from './$types';

export const entries: EntryGenerator = () => TRACE_IDS.map((id) => ({ id }));

export const load: PageServerLoad = ({ params }) => {
	const trace = buildTrace(params.id);
	if (!trace) error(404, 'No trace by that name');
	return { trace };
};
