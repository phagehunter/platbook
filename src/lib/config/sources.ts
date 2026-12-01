import raw from '../../../data/sources.json';

export interface Source {
	id: string;
	name: string;
	publisher: string;
	url: string;
	downloadUrls: string[];
	retrieved: string;
	vintage: string;
	license: string;
	stage: string | null;
	role: string;
	granularity: string;
	records: string;
	limits: string;
	rawPath: string;
	layers?: string[];
}

export const SOURCES = raw.sources as Source[];
export const SOURCE_BY_ID: Record<string, Source> = Object.fromEntries(
	SOURCES.map((s) => [s.id, s])
);
