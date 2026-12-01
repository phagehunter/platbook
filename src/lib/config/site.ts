/**
 * Facts about the site itself. The sitemap and the canonical link of each page are built from `url`.
 */
export const SITE = {
	name: 'Platbook',
	subject: 'A map of the US agricultural system',
	description:
		'A map of where the United States agricultural system operates: farms by county, plants, freight, ports, and stores, drawn from public records.',
	/** full address of the published site with no trailing slash, for example https://example.org/map */
	url: 'https://curtishoffmann.com/platbook',
	/** GitHub repository that receives correction reports, written as owner/name */
	repo: 'phagehunter/platbook'
};
