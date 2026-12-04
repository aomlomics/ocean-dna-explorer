import DataDisplay from "@/app/components/explore/DataDisplay";
import { prisma, trustedPrisma } from "@/app/helpers/prisma";
import Link from "next/link";
import MapComponent from "@/app/components/map/Map";
import TableMetadata from "@/types/tableMetadata";
import { exploreUrl } from "@/app/helpers/utils";
import TaxonomyDonutChart from "@/app/components/charts/TaxonomyDonutChart";
import StatCard from "@/app/components/explore/StatCard";
import DropdownCard from "@/app/components/explore/DropdownCard";
import { SampleIcon, OccurrenceIcon, AnalysisIcon, AssayIcon, TaxonomyIcon } from "@/app/components/icons";
import SampleHeaderMeta, { SampleCategoryBadge } from "@/app/components/explore/sample/SampleIdentity";
import SampleLocationCard from "@/app/components/explore/sample/SampleLocationCard";
import SampleEnvironmentCard from "@/app/components/explore/sample/SampleEnvironmentCard";
import type { AnalysisModel, AssayModel } from "@/app/generated/prisma/models";
import AssaysCard from "@/app/components/assay/AssaysCard";
import TitleHoverTooltip from "@/app/components/explore/TitleHoverTooltip";
import { decodeRouteParams } from "@/app/helpers/utils";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import UntrustedInTrustedMode from "@/app/components/explore/UntrustedInTrustedMode";
import { cookies } from "next/headers";

export async function generateMetadata({
	params
}: {
	params: Promise<{ project_id: string; samp_name: string }>;
}): Promise<Metadata> {
	const { project_id, samp_name } = await decodeRouteParams(params);

	const sample = await prisma.sample.findUnique({
		where: {
			project_id_samp_name: {
				project_id,
				samp_name
			}
		},
		select: {
			id: true
		}
	});

	if (sample) {
		return {
			title: `${samp_name} | ${TableMetadata.sample.plural}`
		};
	} else {
		return {
			title: "Sample not found"
		};
	}
}

export default async function Samp_name({ params }: { params: Promise<{ project_id: string; samp_name: string }> }) {
	const { project_id, samp_name } = await decodeRouteParams(params);

	const query = {
		where: {
			project_id_samp_name: {
				project_id,
				samp_name
			}
		},
		include: {
			Taxonomies: {
				omit: {
					id: true,
					verbatimIdentification: true
				}
			},
			Libraries: {
				select: {
					_count: {
						select: {
							Occurrences: true
						}
					},
					Assay: {
						select: {
							assay_name: true,
							target_gene: true
						}
					},
					Analyses: {
						select: {
							analysis_run_name: true
						}
					}
				}
			}
		}
	};

	let sample = await trustedPrisma.sample.findUnique(query);
	let showTrustedWarning = false;
	if (!sample) {
		const cookieStore = await cookies();
		if (cookieStore.get("trusted")?.value !== "false") sample = await prisma.sample.findUnique(query);
		if (!sample) notFound();
		showTrustedWarning = true;
	}

	const { Taxonomies, Libraries, ...justSample } = sample;

	const uniqueAssays = [] as { assay_name: AssayModel["assay_name"]; target_gene: AssayModel["target_gene"] }[];
	for (const lib of Libraries) {
		if (!uniqueAssays.some((a) => lib.Assay.assay_name === a.assay_name)) {
			uniqueAssays.push(lib.Assay);
		}
	}

	const uniqueAnalyses = Libraries.reduce(
		(acc, lib) => {
			lib.Analyses.forEach((a) => acc.add(a.analysis_run_name));
			return acc;
		},
		new Set() as Set<AnalysisModel["analysis_run_name"]>
	);

	return (
		<div id="sample" className="space-y-6 pb-8">
			{/* Breadcrumb navigation */}
			<div className="text-base breadcrumbs">
				<ul>
					<li>
						<Link href="/explore/project" className="text-primary hover:text-primary-focus">
							Projects
						</Link>
					</li>
					<li>
						<Link href={exploreUrl({ table: "project", project_id })} className="text-primary hover:text-primary-focus">
							{project_id}
						</Link>
					</li>
					<li>
						<Link href="/explore/sample" className="text-primary hover:text-primary-focus">
							Samples
						</Link>
					</li>
					<li>{samp_name}</li>
				</ul>
			</div>

			<header>
				<div className="mb-2 flex flex-wrap items-center gap-3 lg:gap-4">
					<TitleHoverTooltip tooltip={TableMetadata.sample.description}>
						<h1 className="flex items-center gap-2 text-4xl font-semibold text-primary">
							<SampleIcon className="size-8! shrink-0" />
							<span className="min-w-0 wrap-anywhere">{samp_name}</span>
						</h1>
					</TitleHoverTooltip>

					<SampleCategoryBadge samp_category={sample.samp_category} />

					{showTrustedWarning ? <UntrustedInTrustedMode /> : <></>}
				</div>

				<p className="text-lg text-base-content/70 max-w-4xl">
					This sample is a part of the{" "}
					<Link href={exploreUrl({ table: "project", project_id })} className="text-primary hover:text-primary-focus">
						{project_id}
					</Link>{" "}
					project
				</p>

				<SampleHeaderMeta
					neg_cont_type={sample.neg_cont_type}
					pos_cont_type={sample.pos_cont_type}
					eventDate={sample.eventDate}
					eventDateEnd={sample.eventDate_End_ODE}
					expedition_id={sample.expedition_id}
					project_id={project_id}
				/>
			</header>

			<div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-3">
				<MapComponent locations={[sample]} className="aspect-auto! h-full min-h-96 w-full rounded-xl lg:col-span-2" />
				<SampleLocationCard
					geo_loc_name={sample.geo_loc_name}
					env_broad_scale={sample.env_broad_scale}
					env_local_scale={sample.env_local_scale}
					env_medium={sample.env_medium}
					decimalLatitude={sample.decimalLatitude}
					decimalLongitude={sample.decimalLongitude}
				/>
			</div>

			<div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
				<StatCard
					title="Occurrences"
					value={Libraries.reduce((count, lib) => count + lib._count.Occurrences, 0)}
					icon={<OccurrenceIcon />}
					link={`/search?table=occurrence&advanced=[["sample","samp_name","equals","${samp_name}"]]`}
					layout="horizontal"
					tooltip="View as Search"
				/>

				<DropdownCard
					table="analysis"
					icon={<AnalysisIcon />}
					items={Array.from(uniqueAnalyses).reduce(
						(acc, analysis_run_name) => [...acc, { project_id, analysis_run_name }],
						[] as {
							project_id: AnalysisModel["project_id"];
							analysis_run_name: AnalysisModel["analysis_run_name"];
						}[]
					)}
				/>

				<DropdownCard table="assay" items={uniqueAssays.map((a) => a.assay_name)} icon={<AssayIcon />} />

				<StatCard
					title="Taxonomies"
					value={Taxonomies.length}
					icon={<TaxonomyIcon />}
					link={`/search?table=taxonomy&advanced=[["sample","samp_name","equals","${samp_name}"]]`}
					layout="horizontal"
					tooltip="View as Search"
				/>
			</div>

			<SampleEnvironmentCard sample={justSample} />

			<div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3">
				<div className="rounded-xl bg-base-200 p-6 lg:col-span-2">
					<h2 className="mb-4 text-base font-semibold text-base-content/80 sm:text-lg">Sample Information</h2>
					<div className="max-h-110 overflow-y-auto">
						<DataDisplay table="sample" data={justSample} omit={["project_id", "analysis_run_name", "assay_name"]} />
					</div>
				</div>

				<AssaysCard
					id="assays-section"
					title="Assays used on this Sample"
					assays={uniqueAssays}
					className="target:animate-flash"
				/>
			</div>

			{/* Taxonomy Relative Abundance Chart */}
			<div id="taxonomyChart">
				<h2 className="text-xl font-medium mb-4">
					<span className="text-base-content/90">
						Taxonomies found in this <span className="text-primary font-bold">Sample</span>
					</span>
				</h2>
				<div className="w-full">
					<TaxonomyDonutChart taxonomies={Taxonomies} />
				</div>
			</div>
		</div>
	);
}
