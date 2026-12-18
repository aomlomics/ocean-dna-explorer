import DisableTrustedMode from "@/app/components/explore/DisableTrustedMode";
import TitleHoverTooltip from "@/app/components/explore/TitleHoverTooltip";
import { prisma, trustedPrisma } from "@/app/helpers/prisma";
import { decodeRouteParams, exploreUrl } from "@/app/helpers/utils";
import type { TaxonomicRank } from "@/types/globals";
import { TaxonomicRanks } from "@/types/objects";
import TableMetadata from "@/types/tableMetadata";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

export async function generateMetadata({
	params
}: {
	params: Promise<{
		rankOrder: string;
		taxonomy: string;
	}>;
}): Promise<Metadata> {
	const { rankOrder, taxonomy } = await decodeRouteParams(params);

	const hierarchy = await prisma.taxonomicHierarchy.findUnique({
		where: {
			rankOrder_taxonomy: {
				rankOrder,
				taxonomy
			}
		},
		select: {
			rankOrder: true,
			...TaxonomicRanks.reduce((acc, rank) => ({ ...acc, [rank]: true }), {} as Record<TaxonomicRank, true>)
		}
	});

	if (hierarchy) {
		const mostSpecificRank = TaxonomicRanks.find((rank) => hierarchy[rank as TaxonomicRank]) || "taxonomy";

		return {
			title: `TODO: fill this in similarly to taxonomy, except include information about the rankOrder | ${TableMetadata.taxonomicHierarchy.plural}`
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
	params: Promise<{ rankOrder: string; taxonomy: string }>;
}) {
	const { rankOrder, taxonomy } = await decodeRouteParams(params);

	const trustedCheck = await prisma.taxonomicHierarchy.findUnique({
		where: {
			rankOrder_taxonomy: {
				rankOrder,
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
			rankOrder_taxonomy: {
				rankOrder,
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
					<li>{rankOrder}</li>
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
				{rankOrder} {taxonomy}
			</span>
		</div>
	);
}
