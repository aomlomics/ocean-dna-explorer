import { limitGbif } from "@/app/helpers/limitedFetch";
import type { AnalysisModel, TaxonomicHierarchyModel, TaxonomyModel } from "../generated/prisma/models";
import { RanksBySpecificity } from "@/types/objects";

type Item =
	| (TaxonomyModel & {
			TaxonomicHierarchies: (TaxonomicHierarchyModel & {
				Analyses: { analysis_run_name: AnalysisModel["analysis_run_name"] }[];
			})[];
	  })
	| TaxonomicHierarchyModel;

function isEnglishLanguage(language: string | undefined): boolean {
	const lang = (language ?? "").trim().toLowerCase();
	if (!lang) return false;
	if (lang === "en" || lang === "eng" || lang === "english") return true;
	return lang.startsWith("en-") || lang.startsWith("en_") || lang.startsWith("eng-") || lang.startsWith("eng_");
}

function scoreEnglishVernacular(row: {
	vernacularName?: string;
	country?: string;
	preferred?: boolean;
	isPreferredName?: boolean;
}) {
	const name = row.vernacularName?.trim() ?? "";
	if (!name) return -Infinity;
	let score = 0;
	if (row.preferred || row.isPreferredName) score += 40;
	if (["US", "GB", "CA", "AU", "NZ"].includes((row.country ?? "").toUpperCase())) score += 25;
	if (/^[A-Za-z][A-Za-z\s-]*$/.test(name)) score += 5;
	return score;
}

const commonNameCache = new Map<string, Promise<string | null>>();

/** Same English common name the explore taxonomy cards show. */
export function resolveGbifCommonName(item: Item): Promise<string | null> {
	const key = item.taxonomy;
	const cached = commonNameCache.get(key);
	if (cached) return cached;

	const pending = resolveGbifCommonNameUncached(item);
	commonNameCache.set(key, pending);
	return pending;
}

async function resolveGbifCommonNameUncached(item: Item): Promise<string | null> {
	const hierarchy =
		"TaxonomicHierarchies" in item
			? item.TaxonomicHierarchies.toSorted((a, b) => b.Analyses.length - a.Analyses.length)[0]!
			: item;
	const rank = RanksBySpecificity.find((rank) => hierarchy[rank])!;
	const name = hierarchy[rank]!;

	if (!name) return null;

	try {
		const matchUrl = new URL("https://api.gbif.org/v1/species/match");
		matchUrl.searchParams.set("name", name);
		matchUrl.searchParams.set("rank", rank);

		if (hierarchy.kingdom) matchUrl.searchParams.set("kingdom", hierarchy.kingdom);
		if (hierarchy.phylum) matchUrl.searchParams.set("phylum", hierarchy.phylum);
		if (hierarchy.class) matchUrl.searchParams.set("class", hierarchy.class);
		if (hierarchy.order) matchUrl.searchParams.set("order", hierarchy.order);
		if (hierarchy.family) matchUrl.searchParams.set("family", hierarchy.family);
		if (hierarchy.genus) matchUrl.searchParams.set("genus", hierarchy.genus);

		const matchRes = await limitGbif(() => fetch(matchUrl.toString()));
		if (!matchRes.ok) return null;
		const matchJson = (await matchRes.json()) as {
			usageKey?: number;
			speciesKey?: number;
			acceptedUsageKey?: number;
		};

		const key = matchJson.usageKey ?? matchJson.speciesKey ?? matchJson.acceptedUsageKey;
		if (!key) return null;

		const vnRes = await limitGbif(() => fetch(`https://api.gbif.org/v1/species/${key}/vernacularNames?limit=80`));
		if (!vnRes.ok) return null;
		const vnJson = (await vnRes.json()) as {
			results?: {
				vernacularName?: string;
				language?: string;
				country?: string;
				preferred?: boolean;
				isPreferredName?: boolean;
			}[];
		};
		const rows = Array.isArray(vnJson.results) ? vnJson.results : [];
		const englishRows = rows.filter((r) => isEnglishLanguage(r.language) && r.vernacularName?.trim());
		if (!englishRows.length) return null;

		englishRows.sort((a, b) => {
			const scoreDiff = scoreEnglishVernacular(b) - scoreEnglishVernacular(a);
			if (scoreDiff !== 0) return scoreDiff;
			return (a.vernacularName ?? "").localeCompare(b.vernacularName ?? "");
		});
		return englishRows[0]?.vernacularName?.trim() || null;
	} catch {
		return null;
	}
}
