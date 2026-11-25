/** GBIF `distributions[].threatStatus` vocabulary, ordered from least to most severe. */
const GBIF_THREAT_LABELS: [string, string][] = [
	["NOT_EVALUATED", "Not Evaluated"],
	["DATA_DEFICIENT", "Data Deficient"],
	["LEAST_CONCERN", "Least Concern"],
	["NEAR_THREATENED", "Near Threatened"],
	["VULNERABLE", "Vulnerable"],
	["ENDANGERED", "Endangered"],
	["CRITICALLY_ENDANGERED", "Critically Endangered"],
	["EXTINCT_IN_THE_WILD", "Extinct in the Wild"],
	["EXTINCT", "Extinct"]
];

const ENGLISH_SPEAKING_COUNTRIES = ["US", "GB", "CA", "AU", "NZ"];

type VernacularName = {
	vernacularName?: string;
	language?: string;
	country?: string;
	preferred?: boolean;
	isPreferredName?: boolean;
};

// Lookups are cached for the page's lifetime, including misses, so each name is only requested once.
const taxonKeyCache = new Map<string, number | null>();
const commonNameCache = new Map<number, string | null>();

/** Scientific name is the last rank of the taxonomy path (e.g. "...;Mola;Mola_mola;" -> "Mola mola"). */
export function getScientificName(taxonomy: string): string {
	const lastRank = taxonomy.split(";").findLast((rank) => rank.trim());
	return lastRank?.trim().replace(/_/g, " ") || taxonomy;
}

/** Fetches JSON from the GBIF API, or null if the request fails. */
async function gbifGet<T>(path: string): Promise<T | null> {
	try {
		const res = await fetch(`https://api.gbif.org/v1${path}`);
		return res.ok ? ((await res.json()) as T) : null;
	} catch {
		return null;
	}
}

async function getTaxonKey(scientificName: string): Promise<number | null> {
	const name = scientificName.trim();
	if (!name) return null;
	if (!taxonKeyCache.has(name)) {
		const match = await gbifGet<{ usageKey?: number; speciesKey?: number; acceptedUsageKey?: number }>(
			`/species/match?name=${encodeURIComponent(name)}`
		);
		const key = Number(match?.usageKey ?? match?.speciesKey ?? match?.acceptedUsageKey ?? NaN);
		taxonKeyCache.set(name, Number.isFinite(key) ? key : null);
	}
	return taxonKeyCache.get(name) ?? null;
}

const isEnglish = (language?: string) => /^(english|eng?([-_].*)?)$/i.test(language?.trim() ?? "");

/** Prefers names GBIF marks as preferred, then ones from English-speaking countries, then plain Latin letters. */
function scoreVernacularName(row: VernacularName): number {
	return (
		(row.preferred || row.isPreferredName ? 40 : 0) +
		(ENGLISH_SPEAKING_COUNTRIES.includes((row.country ?? "").toUpperCase()) ? 25 : 0) +
		(/^[A-Za-z][A-Za-z\s-]*$/.test(row.vernacularName?.trim() ?? "") ? 5 : 0)
	);
}

/** Best English common name GBIF has for the scientific name, or null. */
export async function fetchGbifCommonName(scientificName: string): Promise<string | null> {
	const taxonKey = await getTaxonKey(scientificName);
	if (!taxonKey) return null;
	if (!commonNameCache.has(taxonKey)) {
		const json = await gbifGet<{ results?: VernacularName[] }>(`/species/${taxonKey}/vernacularNames?limit=80`);
		const best = (json?.results ?? [])
			.filter((row) => isEnglish(row.language) && row.vernacularName?.trim())
			.sort(
				(a, b) => scoreVernacularName(b) - scoreVernacularName(a) || a.vernacularName!.localeCompare(b.vernacularName!)
			)[0];
		commonNameCache.set(taxonKey, best?.vernacularName?.trim() || null);
	}
	return commonNameCache.get(taxonKey) ?? null;
}

/** Most severe IUCN category GBIF reports for the scientific name, or null if none. */
export async function fetchGbifIucnStatus(scientificName: string): Promise<string | null> {
	const taxonKey = await getTaxonKey(scientificName);
	if (!taxonKey) return null;
	const json = await gbifGet<{ results?: { threatStatus?: string }[] }>(`/species/${taxonKey}/distributions?limit=200`);
	const statuses = new Set(
		(json?.results ?? []).map((row) => (row.threatStatus ?? "").trim().toUpperCase().replace(/\s+/g, "_"))
	);
	return GBIF_THREAT_LABELS.findLast(([status]) => statuses.has(status))?.[1] ?? null;
}
