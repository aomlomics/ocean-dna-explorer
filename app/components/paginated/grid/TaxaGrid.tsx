"use client";

import type { AnalysisModel } from "@/app/generated/prisma/models/Analysis";
import TaxaGridItem from "./TaxaGridItem";
import Grid from "./Grid";
import { TaxonomicRanks } from "@/types/objects";

export default function TaxaGrid({ analysis_run_name }: { analysis_run_name: AnalysisModel["analysis_run_name"] }) {
	return (
		<Grid
			Child={TaxaGridItem}
			table={"taxonomy"}
			where={{
				Assignments: {
					some: {
						analysis_run_name
					}
				}
			}}
			extraQueryParams={[
				["relations", "taxonomicHierarchies,analyses"],
				["relationsFields", `taxonomicHierarchies,taxonomy,${TaxonomicRanks}`],
				["relationsFields", "analyses,analysis_run_name"]
			]}
		/>
	);
}
