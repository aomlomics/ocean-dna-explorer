"use client";

import { useState } from "react";
import Link from "next/link";
import PagerControls from "@/app/components/home/PagerControls";
import { TrustedIcon, UntrustedIcon } from "@/app/components/icons";
import { exploreUrl } from "@/app/helpers/utils";

export type AnalysisRow = {
	analysis_run_name: string;
	assay_name: string;
	target_gene: string;
	trusted: boolean;
};

// Rows are a fixed height (h-14 = 3.5rem) with a gap-1 (0.25rem) between them, so a full page has a known height.
const ROW_HEIGHT_REM = 3.5;
const ROW_GAP_REM = 0.25;

/**
 * Pages through a project's analyses. The server only sends plain data (a few short strings per analysis),
 * and this component renders just the page being shown, so a project with many analyses stays cheap.
 */
export default function AnalysisPager({
	project_id,
	analyses,
	pageSize
}: {
	project_id: string;
	analyses: AnalysisRow[];
	pageSize: number;
}) {
	const [page, setPage] = useState(0);
	const pageCount = Math.ceil(analyses.length / pageSize);
	const start = page * pageSize;
	const end = Math.min(start + pageSize, analyses.length);

	return (
		<div className="flex flex-col gap-2">
			{/* Reserve room for a full page so the card doesn't change size on the last (shorter) page. */}
			<ul
				className="flex flex-col gap-1"
				style={
					pageCount > 1
						? { minHeight: `${pageSize * ROW_HEIGHT_REM + (pageSize - 1) * ROW_GAP_REM}rem` }
						: undefined
				}
			>
				{analyses.slice(start, end).map((analysis) => (
					<li key={analysis.analysis_run_name} className="h-14">
						<Link
							href={exploreUrl({ table: "analysis", project_id, analysis_run_name: analysis.analysis_run_name })}
							className="flex h-full items-center gap-3 rounded-lg px-3 transition-colors hover:bg-base-300/60"
						>
							<span className="min-w-0 flex-1">
								<span className="block truncate text-base font-semibold text-base-content">
									{analysis.analysis_run_name}
								</span>
								<span className="block truncate text-xs text-base-content/70">
									{analysis.target_gene} · {analysis.assay_name}
								</span>
							</span>
							<span
								className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-base-content"
								title={analysis.trusted ? "Trusted" : "Untrusted"}
							>
								{analysis.trusted ? (
									<TrustedIcon className="size-6! h-6! w-6!" />
								) : (
									<UntrustedIcon className="size-6! h-6! w-6!" />
								)}
								<span className="hidden sm:inline">{analysis.trusted ? "Trusted" : "Untrusted"}</span>
							</span>
						</Link>
					</li>
				))}
			</ul>
			{pageCount > 1 ? (
				<PagerControls
					label="Project analyses"
					prevLabel="Previous analyses"
					nextLabel="Next analyses"
					canPrev={page > 0}
					canNext={page < pageCount - 1}
					onPrev={() => setPage((p) => p - 1)}
					onNext={() => setPage((p) => p + 1)}
				>
					{start + 1}–{end} of {analyses.length}
				</PagerControls>
			) : null}
		</div>
	);
}
