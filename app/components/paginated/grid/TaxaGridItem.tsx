"use client";

import Link from "next/link";
import PhyloPicClient from "@/app/components/images/PhyloPicClient";
import { useEffect, useMemo, useState } from "react";
import { exploreUrl } from "@/app/helpers/utils";
import { asGbifName, getBestRank, resolveGbifCommonName } from "@/app/helpers/resolveGbifCommonName";
import type { AnalysisModel, TaxonomicHierarchyModel, TaxonomyModel } from "@/app/generated/prisma/models";

const commonNameCache = new Map<string, string | null>();
const COMMON_NAME_CACHE_VERSION = "en-v2";

//TODO: make common name and images not be the same for every instance of component
export default function TaxaGridItem({
	item,
	showCommonName = true
}: {
	item: TaxonomyModel & {
		TaxonomicHierarchies: (TaxonomicHierarchyModel & {
			Analyses: { analysis_run_name: AnalysisModel["analysis_run_name"] }[];
		})[];
	};
	showCommonName?: boolean;
}) {
	const mostCommonHierarchy = item.TaxonomicHierarchies.toSorted((a, b) => b.Analyses.length - a.Analyses.length)[0]!;

	const bestRank = useMemo(() => getBestRank(mostCommonHierarchy), [mostCommonHierarchy]);
	const [commonName, setCommonName] = useState<string | null>(null);
	const cacheKey = useMemo(
		() => `${COMMON_NAME_CACHE_VERSION}:${asGbifName(mostCommonHierarchy)}`,
		[mostCommonHierarchy]
	);

	useEffect(() => {
		if (!showCommonName) return;
		if (!cacheKey) return;
		if (commonNameCache.has(cacheKey)) {
			// eslint-disable-next-line react-hooks/set-state-in-effect
			setCommonName(commonNameCache.get(cacheKey) ?? null);
			return;
		}

		let cancelled = false;
		resolveGbifCommonName(mostCommonHierarchy).then((name) => {
			if (cancelled) return;
			commonNameCache.set(cacheKey, name);
			setCommonName(name);
		});
		return () => {
			cancelled = true;
		};
	}, [cacheKey, mostCommonHierarchy, showCommonName]);

	return (
		<Link
			href={exploreUrl({
				table: "taxonomy",
				taxonomy: item.taxonomy
			})}
			key={item.taxonomy}
			className="card relative z-0 hover:z-50 bg-base-200 hover:bg-base-300 transition-colors duration-200 aspect-square overflow-visible"
		>
			<div className="card-body p-2 lg:p-3 gap-0">
				<div
					className="tooltip before:text-base-content before:bg-base-200 before:border before:border-base-content/20 tooltip-top before:max-w-[min(90vw,24rem)] before:whitespace-normal before:wrap-anywhere w-full mb-2"
					data-tip={item.taxonomy}
				>
					{bestRank ? (
						<div className="flex flex-col gap-0.5">
							<p className="text-primary text-xs font-medium leading-4 h-4">{bestRank.label}:</p>
							<p className="wrap-break-word text-sm leading-4">{bestRank.value}</p>
							{showCommonName ? (
								<p className="text-xs text-base-content/85 min-h-4 leading-4">
									{commonName ? commonName : "No common name found"}
								</p>
							) : null}
						</div>
					) : (
						<p className="text-sm text-error">Error: no taxonomy rank found</p>
					)}
				</div>

				<div className="grow min-h-0 border-t pt-2">
					<PhyloPicClient taxonomy={mostCommonHierarchy} />
				</div>
			</div>
		</Link>
	);
}
