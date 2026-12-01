import { SITE } from '$lib/config/site';
import { TRACE_IDS } from '$lib/server/trace';

export const prerender = true;

const PAGES = [
	'',
	'trace/',
	...TRACE_IDS.map((id) => `trace/${id}/`),
	'county/',
	'learn/',
	'learn/reading-the-map/',
	'learn/inspection-mark/',
	'learn/consolidation/',
	'learn/limits/',
	'coverage/',
	'sources/',
	'about/',
	'feedback/'
];

/** A sitemap needs full addresses. Until the site has one, the file is written with no entries. */
export function GET() {
	const urls = SITE.url
		? PAGES.map((p) => `\t<url><loc>${SITE.url}/${p}</loc></url>`).join('\n')
		: '\t<!-- The published address is not set yet (src/lib/config/site.ts). -->';
	const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
	return new Response(body, { headers: { 'content-type': 'application/xml' } });
}
