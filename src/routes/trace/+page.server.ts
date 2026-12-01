import { traceList } from '$lib/server/trace';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ traces: traceList() });
