import { base } from '$app/paths';
import { busy } from './busy.svelte';

const cache = new Map<string, Promise<unknown>>();

/** The page listens for this event to tell the reader that some data did not arrive. */
export const LOAD_FAILED = 'data-load-failed';
function reportFailure(path: string) {
	if (typeof window !== 'undefined')
		window.dispatchEvent(new CustomEvent(LOAD_FAILED, { detail: path }));
}

/**
 * Fetch a JSON file under /data once and reuse the result. A file that does not exist resolves to
 * null quietly. A request that fails for any other reason also resolves to null and is reported.
 */
export function dataJSON<T>(path: string): Promise<T | null> {
	let p = cache.get(path);
	if (!p) {
		busy.n++;
		p = fetch(`${base}/data/${path}`)
			.then((r) => {
				if (r.ok) return r.json();
				// 404 means the file has not been built, which the site shows as "awaiting data"
				if (r.status !== 404) reportFailure(path);
				return null;
			})
			.catch(() => {
				reportFailure(path);
				return null;
			})
			.finally(() => busy.n--);
		cache.set(path, p);
	}
	return p as Promise<T | null>;
}

export interface Manifest {
	built: string;
	tilesets: Record<string, { layers: string[]; bytes: number }>;
	estIndex: boolean;
}

export const loadManifest = () => dataJSON<Manifest>('manifest.json');
