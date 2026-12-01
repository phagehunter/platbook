import type { Walk } from '$lib/config/foods';
import { buildTrace, TRACE_IDS } from '$lib/server/trace';
import type { PageServerLoad } from './$types';

/** The steps of each trace, in short form, for following a food on the map. */
export const load: PageServerLoad = () => ({
	walks: TRACE_IDS.map((id) => buildTrace(id))
		.filter((t) => !!t)
		.map((t): Walk => ({
			id: t.id,
			name: t.name,
			steps: t.steps.map((s) => ({
				stage: s.stage,
				title: s.title,
				text: s.text[0] ?? '',
				view: s.map?.href ?? null,
				layers: s.layers
			}))
		}))
});
