import DisableTrustedMode from "@/app/components/explore/DisableTrustedMode";
import TitleHoverTooltip from "@/app/components/explore/TitleHoverTooltip";
import { prisma, trustedPrisma } from "@/app/helpers/prisma";
import { decodeRouteParams, exploreUrl } from "@/app/helpers/utils";
import type { TaxonomicRank } from "@/types/globals";
import TableMetadata from "@/types/tableMetadata";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

export async function generateMetadata({
	params
}: {
	params: Promise<{
		refDb: string;
		taxonomy: string;
	}>;
}): Promise<Metadata> {
	const { refDb, taxonomy } = await decodeRouteParams(params);

	const result = await prisma.$transaction(async (tx) => {
		const backbone = await prisma.taxonomicBackbone.findUnique({
			where: {
				refDb
			},
			select: {
				rankOrder: true
			}
		});

		if (backbone) {
			const hierarchy = await prisma.taxonomicHierarchy.findUnique({
				where: {
					refDb_taxonomy: {
						refDb,
						taxonomy
					}
				},
				select: {
					refDb: true,
					...backbone.rankOrder.reduce((acc, rank) => ({ ...acc, [rank]: true }), {} as Record<TaxonomicRank, true>)
				}
			});

			if (hierarchy) {
				return { backbone, hierarchy };
			}
		}
	});

	if (result) {
		const mostSpecificRank =
			result.backbone.rankOrder.find((rank) => result.hierarchy[rank as TaxonomicRank]) || "taxonomy";

		return {
			title: `TODO: fill this in similarly to taxonomy, except include information about the refDb | ${TableMetadata.taxonomicHierarchy.plural}`
		};
	} else {
		return {
			title: "TaxonomicHierarchy not found"
		};
	}
}

export default async function Project_id_Analysis_run_name_Taxonomy({
	params
}: {
	params: Promise<{ refDb: string; taxonomy: string }>;
}) {
	const { refDb, taxonomy } = await decodeRouteParams(params);

	const trustedCheck = await prisma.taxonomicHierarchy.findUnique({
		where: {
			refDb_taxonomy: {
				refDb,
				taxonomy
			}
		},
		select: {
			_count: {
				select: {
					Analyses: {
						where: {
							trusted: true
						}
					}
				}
			}
		}
	});

	if (!trustedCheck) notFound();

	const cookieStore = await cookies();
	if (!trustedCheck._count.Analyses && cookieStore.get("trusted")?.value !== "false") {
		return <DisableTrustedMode />;
	}

	const hierarchy = (await trustedPrisma.taxonomicHierarchy.findUnique({
		where: {
			refDb_taxonomy: {
				refDb,
				taxonomy
			}
		}
	}))!;

	return (
		<div className="space-y-6 pb-8">
			{/* Breadcrumb navigation */}
			<div className="text-base breadcrumbs">
				<ul>
					<li>Taxonomic Backbones</li>
					<li>{refDb}</li>
					<li>
						<Link href="/explore/taxonomy" className="text-primary hover:text-primary-focus">
							Taxonomies
						</Link>
					</li>
					<li>
						<Link href={exploreUrl({ table: "taxonomy", taxonomy })} className="text-primary hover:text-primary-focus">
							{taxonomy}
						</Link>
					</li>
					<li>
						<Link href="/explore/taxonomicHierarchy" className="text-primary hover:text-primary-focus">
							Taxonomic Hierarchies
						</Link>
					</li>
					<li>Taxonomic Hierarchy</li>
				</ul>
			</div>

			<header>
				<div className="flex items-center mb-2 flex-col gap-1 lg:flex-row lg:gap-5">
					<TitleHoverTooltip table="taxonomicHierarchy">
						<h1 className="flex items-center gap-2 text-4xl font-semibold text-primary">
							TODO: TaxonomicHierarchyIcon Taxonomic Hierarchy
						</h1>
					</TitleHoverTooltip>
				</div>
			</header>

			<span>
				{refDb} {taxonomy}
			</span>
		</div>
	);
}
