/**
 * Facts about the site itself. The publishing address is not decided yet, so `url` stays empty,
 * and the pages that depend on it (the sitemap, canonical links) say so in place of guessing.
 */
export const SITE = {
	name: 'Platbook',
	subject: 'A map of the US agricultural system',
	description:
		'A map of where the United States agricultural system operates: farms by county, plants, freight, ports, and stores, drawn from public records.',
	/** full address of the published site with no trailing slash, for example https://example.org/map */
	url: '',
	/** GitHub repository that receives correction reports, written as owner/name */
	repo: 'phagehunter/platbook'
};
