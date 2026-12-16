import { prisma, trustedPrisma } from "@/app/helpers/prisma";
import Map from "@/app/components/map/Map";
import Link from "next/link";
import { RanksBySpecificity } from "@/types/objects";
import TableMetadata from "@/types/tableMetadata";
import { AnalysisIcon, FeatureIcon, ProjectIcon, SampleIcon, TaxonomyIcon } from "@/app/components/icons";
import GbifIucnStatus from "@/app/components/images/GbifIucnStatus";
import { matchGbifForPhylopic } from "@/app/components/images/matchGbifForPhylopic";
import TaxonomyVisualToggle from "@/app/components/images/TaxonomyVisualToggle";
import CopyButton from "@/app/components/CopyButton";
import TableInfo from "@/app/components/TableInfo";
import { decodeRouteParams } from "@/app/helpers/utils";
import { resolveGbifCommonName } from "@/app/helpers/resolveGbifCommonName";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prismaImages } from "@/app/helpers/prismaImages";
import type { ImageWithRelations } from "@/prismaImages/generated/zod";
import type {
	TaxonomySpotlightModel,
	AnalysisModel,
	TaxonomicHierarchyModel
} from "@/app/generated/prisma/models";
import { cookies } from "next/headers";
import DisableTrustedMode from "@/app/components/explore/DisableTrustedMode";
import HierarchyDisplay from "@/app/components/explore/HierarchyDisplay";

export async function generateMetadata({ params }: { params: Promise<{ taxonomy: string }> }): Promise<Metadata> {
	const { taxonomy } = await decodeRouteParams(params);

	const dbTaxonomy = await prisma.taxonomy.findUnique({
		where: {
			taxonomy
		},
		select: {
			TaxonomicHierarchies: {
				orderBy: {
					Analyses: {
						_count: "desc"
					}
				},
				take: 1,
				include: {
					Analyses: {
						select: {
							_count: true
						}
					}
				}
			}
		}
	});

	if (dbTaxonomy) {
		const hierarchy = dbTaxonomy.TaxonomicHierarchies[0];
		if (hierarchy) {
			const mostSpecificRank = RanksBySpecificity.find((rank) => hierarchy[rank]) || "taxonomy";
			const gbifResult = await resolveTaxonomyPageGbif(hierarchy);

			return {
				title: `${hierarchy[mostSpecificRank]} | ${TableMetadata.taxonomy.plural}`,
				description: `Explore the ${gbifResult?.commonName || hierarchy[mostSpecificRank]} taxonomy, including its photos, Red List status, taxonomic classification, and the detected locations.`
			};
		}
	}

	return {
		title: "Taxonomy not found"
	};
}

/** PhyloPic URL for this page — GBIF backbone match is identical to PhyloPicClient (`matchGbifForPhylopic` only). Common name uses the explore-card resolver. */
async function resolveTaxonomyPageGbif(hierarchy: TaxonomicHierarchyModel): Promise<{
	taxonKey: number | null;
	mediaTaxonKey: number | null;
	commonName: string | null;
	phyloPic: { imageUrl: string | null; rank: string; title: string } | null;
} | null> {
	const [matched, commonName] = await Promise.all([matchGbifForPhylopic(hierarchy), resolveGbifCommonName(hierarchy)]);
	if (!matched) {
		if (!commonName) return null;
		return { taxonKey: null, mediaTaxonKey: null, commonName, phyloPic: null };
	}

	const { taxonKey, objectIDs, rankMatched, mediaTaxonKey } = matched;

	let imageUrl: string | null = null;
	let title = "";

	try {
		const phyloPicRes = await fetch(
			`https://api.phylopic.org/resolve/gbif.org/species?embed_primaryImage=true&objectIDs=${objectIDs}`
		);
		if (phyloPicRes.ok) {
			const phyloPicJson = await phyloPicRes.json();

			if (!phyloPicJson.errors && phyloPicJson._embedded?.primaryImage?._links?.vectorFile?.href) {
				imageUrl = phyloPicJson._embedded.primaryImage._links.vectorFile.href;
				title = phyloPicJson._embedded.primaryImage._links.self.title ?? "";
			}
		}
	} catch (err) {
		console.error(err);
	}

	return {
		taxonKey,
		mediaTaxonKey,
		commonName,
		phyloPic: { imageUrl, rank: rankMatched, title }
	};
}

export default async function TaxonomyPage({ params }: { params: Promise<{ taxonomy: string }> }) {
	const { taxonomy } = await decodeRouteParams(params);

	const trustedCheck = await prisma.taxonomy.findUnique({
		where: {
			taxonomy
		},
		select: {
			_count: {
				select: {
					TaxonomicHierarchies: {
						where: {
							Analyses: {
								some: {
									trusted: true
								}
							}
						}
					}
				}
			}
		}
	});

	if (!trustedCheck) notFound();

	const cookieStore = await cookies();
	if (!trustedCheck._count.TaxonomicHierarchies && cookieStore.get("trusted")?.value !== "false") {
		return <DisableTrustedMode />;
	}

	const dbTaxonomy = (await trustedPrisma.taxonomy.findUnique({
		where: {
			taxonomy
		},
		include: {
			Samples: true,
			TaxonomicHierarchies: {
				orderBy: {
					Analyses: {
						_count: "desc"
					}
				},
				include: {
					Analyses: {
						distinct: ["project_id", "analysis_run_name"],
						select: {
							project_id: true,
							analysis_run_name: true
						}
					}
				}
			},
			TaxonomySpotlights: true
		}
	}))!;

	//get images and attributions for spotlights
	const images = await prismaImages.image.findMany({
		where: {
			url: {
				in: dbTaxonomy.TaxonomySpotlights.map((sl) => sl.imageFileUrl_ODE)
			}
		},
		include: {
			Attribution: true
		}
	});
	const spotlightsWithImages = dbTaxonomy.TaxonomySpotlights.map((sl) => ({
		...sl,
		Image: images.find((i) => sl.imageFileUrl_ODE === i.url)
	})) as (TaxonomySpotlightModel & { Image: ImageWithRelations })[];

	const uniqueSubmissions = {} as Record<AnalysisModel["project_id"], AnalysisModel["analysis_run_name"][]>;
	for (const hier of dbTaxonomy.TaxonomicHierarchies) {
		for (const a of hier.Analyses) {
			(uniqueSubmissions[a.project_id] ??= []).push(a.analysis_run_name);
		}
	}

	const uniqueProjects = Object.keys(uniqueSubmissions);
	const uniqueAnalyses = Object.entries(uniqueSubmissions).flatMap(([project_id, analyses]) =>
		analyses.map((analysis_run_name) => ({ project_id, analysis_run_name }))
	);

	const mostCommonHierarchy = dbTaxonomy.TaxonomicHierarchies[0]!;
	const mostSpecificRank = RanksBySpecificity.find((rank) => mostCommonHierarchy[rank])!;
	const displayName = mostCommonHierarchy[mostSpecificRank]!;

	const pageGbif = await resolveTaxonomyPageGbif(mostCommonHierarchy);
	const phyloPic = pageGbif?.phyloPic ?? null;

	return (
		<div id="taxonomy" className="container mx-auto py-6 space-y-6 max-w-full pb-8">
			<div className="text-base breadcrumbs">
				<ul>
					<li>
						<Link href="/explore/taxonomy" className="text-primary hover:text-primary-focus">
							Taxonomies
						</Link>
					</li>
					<li className="wrap-anywhere">{taxonomy}</li>
				</ul>
			</div>

			<header>
				<div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
					<h1 className="mb-0 flex items-center gap-2 text-4xl font-semibold leading-[1.05] text-primary">
						<TaxonomyIcon className="size-8! shrink-0" />
						<span className="min-w-0 wrap-anywhere">{displayName}</span>
					</h1>

					<TableInfo table="taxonomy" />

					<span className="-translate-y-2 shrink-0 rounded-md bg-base-300 px-2.5 py-1 text-sm font-medium leading-normal text-base-content mr-2">
						{mostSpecificRank}
					</span>
				</div>

				<p className="text-lg text-base-content/70">
					Found in {dbTaxonomy.Samples.length === 1 ? "1 sample" : `${dbTaxonomy.Samples.length} samples`} across{" "}
					{uniqueProjects.length === 1 ? "1 project" : `${uniqueProjects.length} projects`}
				</p>
			</header>

			{/* Main grid: image + ranks (left), map + Red List (right), summary cards (bottom) */}
			<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
				<div className="bg-base-200 rounded-lg p-5 shadow-sm h-full">
					<TaxonomyVisualToggle
						// same hierarchy the server-side PhyloPic lookup uses, so the client fallback matches it
						taxonomy={mostCommonHierarchy}
						mediaTaxonKey={pageGbif?.mediaTaxonKey ?? null}
						databaseRankKey={mostSpecificRank}
						phyloPicUrl={phyloPic?.imageUrl ?? null}
						phyloRank={phyloPic?.rank ?? ""}
						phyloTitle={phyloPic?.title ?? ""}
						altScientificName={displayName}
						databaseRankLabel={mostSpecificRank}
						databaseScientificName={displayName}
						commonName={pageGbif?.commonName ?? null}
						taxonomySpotlights={spotlightsWithImages}
					>
						<div className="flex flex-col items-start gap-3">
							<CopyButton taxonomy={taxonomy} variant="button" label="Copy Taxonomy" />

							<div className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1.5">
								<HierarchyDisplay hierarchies={dbTaxonomy.TaxonomicHierarchies} />
							</div>
						</div>
					</TaxonomyVisualToggle>
				</div>

				<div className="space-y-4">
					<Map locations={dbTaxonomy.Samples} where={{ taxonomy }} cluster className="lg:h-105 w-full rounded-lg" />
					{pageGbif?.mediaTaxonKey != null ? (
						<div className="bg-base-200 rounded-lg p-6 shadow-sm">
							<GbifIucnStatus taxonKey={pageGbif.mediaTaxonKey} />
						</div>
					) : null}
				</div>

				<div className="lg:col-span-2">
					<div className="grid grid-cols-2 sm:grid-cols-4 gap-4 w-full lg:w-2/3">
						<Link href={`/search?table=analysis&advanced=[["taxonomy", "taxonomy", "contains", "${taxonomy}"]]`}>
							<div
								className="tooltip tooltip-top flex aspect-square w-full flex-col justify-center bg-base-200 hover:bg-base-300 p-2 rounded-lg transition-all duration-300 hover:scale-105 sm:aspect-auto before:text-base-content before:bg-base-200 before:border before:border-base-content/20"
								data-tip="View Analyses as Search"
							>
								<div className="w-20 h-20 flex items-center justify-center text-primary mx-auto">
									<AnalysisIcon />
								</div>
								<div className="text-center mb-1">
									<div className="text-3xl font-bold text-primary">{uniqueAnalyses.length}</div>
									<div className="text-sm font-medium text-base-content/70 uppercase">Analyses</div>
								</div>
							</div>
						</Link>

						<Link href={`/search?table=project&advanced=[["taxonomy", "taxonomy", "contains", "${taxonomy}"]]`}>
							<div
								className="tooltip tooltip-top flex aspect-square w-full flex-col justify-center bg-base-200 hover:bg-base-300 p-2 rounded-lg transition-all duration-300 hover:scale-105 sm:aspect-auto before:text-base-content before:bg-base-200 before:border before:border-base-content/20"
								data-tip="View Projects as Search"
							>
								<div className="w-20 h-20 flex items-center justify-center text-primary mx-auto">
									<ProjectIcon />
								</div>
								<div className="text-center mb-1">
									<div className="text-3xl font-bold text-primary">{uniqueProjects.length}</div>
									<div className="text-sm font-medium text-base-content/70 uppercase">Projects</div>
								</div>
							</div>
						</Link>

						<Link href={`/search?table=sample&advanced=[["taxonomy", "taxonomy", "contains", "${taxonomy}"]]`}>
							<div
								className="tooltip tooltip-top flex aspect-square w-full flex-col justify-center bg-base-200 hover:bg-base-300 p-2 rounded-lg transition-all duration-300 hover:scale-105 sm:aspect-auto before:text-base-content before:bg-base-200 before:border before:border-base-content/20"
								data-tip="View Samples as Search"
							>
								<div className="w-20 h-20 flex items-center justify-center text-primary mx-auto">
									<SampleIcon />
								</div>
								<div className="text-center mb-1">
									<div className="text-3xl font-bold text-primary">{dbTaxonomy.Samples.length}</div>
									<div className="text-sm font-medium text-base-content/70 uppercase">Samples</div>
								</div>
							</div>
						</Link>

						<Link
							href={{
								pathname: "/search",
								query: {
									table: "feature",
									advanced: JSON.stringify([["taxonomy", "taxonomy", "contains", taxonomy]])
								}
							}}
						>
							<div
								className="tooltip tooltip-top flex aspect-square w-full flex-col justify-center bg-base-200 hover:bg-base-300 p-2 rounded-lg transition-all duration-300 hover:scale-105 sm:aspect-auto before:text-base-content before:bg-base-200 before:border before:border-base-content/20"
								data-tip="Find other Features with this Taxonomy"
							>
								<div className="w-20 h-20 flex items-center justify-center text-primary mx-auto">
									<FeatureIcon />
								</div>
								<div className="text-center mb-1 px-2">
									<div className="text-sm font-medium text-base-content/70 uppercase">Features</div>
									<div className="text-sm font-semibold text-primary leading-snug">
										Find other Features with this Taxonomy
									</div>
								</div>
							</div>
						</Link>
					</div>
				</div>
			</div>
		</div>
	);
}
