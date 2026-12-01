import { base } from '$app/paths';
import type { Hit } from './lookup';

/** The map address that shows one search answer, for search boxes that sit on other pages. */
export function hitHref(hit: Exclude<Hit, { kind: 'note' }>): string {
	const at = (c: [number, number]) => `${c[1].toFixed(4)}~${c[0].toFixed(4)}`;
	switch (hit.kind) {
		case 'est':
			return `${base}/?f=fsis~${hit.id}~${at(hit.center)}`;
		case 'site':
			return `${base}/?f=${hit.layer}~${hit.id}~${at(hit.center)}`;
		case 'port':
			return `${base}/?tr=all&tp=${hit.code}`;
		case 'zone':
			return `${base}/?fl=02&z=${hit.zone}`;
		case 'state': {
			const [[w, s], [e, n]] = hit.bounds;
			return `${base}/#5.5/${((s + n) / 2).toFixed(2)}/${((w + e) / 2).toFixed(2)}`;
		}
		case 'zip':
			return `${base}/?near=${hit.label.replace('ZIP ', '')}`;
		default:
			return `${base}/?near=${hit.center[1].toFixed(4)},${hit.center[0].toFixed(4)}&label=${encodeURIComponent(hit.label)}`;
	}
}
