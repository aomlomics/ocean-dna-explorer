"use client";

import { useMemo, useRef, useState } from "react";
import {
	COMPOSITION_SUNBURST_DEFAULT_INNER_RANK,
	COMPOSITION_SUNBURST_DEFAULT_OUTER_RANK,
	type AssignsWithOccs,
	type TaxonomiesByName
} from "../../wrappers/TaxonomyVisualize";
import type { Chart as ChartJS } from "chart.js";
import type { TaxonomicRank } from "@/types/globals";
import ChartCopyButton from "../../ChartCopyButton";
import TaxonomySunburst from "../../custom/TaxonomySunburst";
import type { TaxonomicBackboneModel } from "@/app/generated/prisma/models";
import Orderlist from "@/app/components/Orderlist";

export default function CompositionSunburst({
	assignsWithOccs,
	taxonomiesByName,
	taxaRanksWithData,
	backbones
}: {
	assignsWithOccs: AssignsWithOccs;
	taxonomiesByName: TaxonomiesByName;
	taxaRanksWithData: TaxonomicRank[];
	backbones?: TaxonomicBackboneModel["rankOrder"][];
}) {
	const ref = useRef<ChartJS<"doughnut">>(null);

	const [backboneOrder, setBackboneOrder] = useState(backbones);
	const [parentRank, setParentRank] = useState(COMPOSITION_SUNBURST_DEFAULT_INNER_RANK);
	const [childRank, setChildRank] = useState(COMPOSITION_SUNBURST_DEFAULT_OUTER_RANK);

	//if backbones is provided, sort assignments in selected order
	const sortedAssigns = useMemo(
		() =>
			backboneOrder
				? assignsWithOccs
						.filter((a) => backboneOrder.find((bb) => bb === a.rankOrder))
						.sort((a, b) => backboneOrder.indexOf(a.rankOrder) - backboneOrder.indexOf(b.rankOrder))
				: assignsWithOccs,
		[backboneOrder, assignsWithOccs]
	);

	return (
		<div className="flex flex-col items-center">
			<div className="w-full flex justify-center items-end gap-5 mb-4">
				{backbones ? (
					<Orderlist label="Backbones" list={backbones} listOrder={backboneOrder!} setListOrder={setBackboneOrder} />
				) : (
					<></>
				)}

				<fieldset className="fieldset p-0">
					<legend className="fieldset-legend">Inner ring:</legend>

					<select
						value={parentRank}
						onChange={(e) => {
							const newParent = e.target.value as TaxonomicRank;
							const parentIndex = taxaRanksWithData.indexOf(newParent);
							const childIndex = taxaRanksWithData.indexOf(childRank);

							setParentRank(newParent);

							// Ensure the child rank remains below the parent rank.
							if (childIndex <= parentIndex) {
								setChildRank(taxaRanksWithData[parentIndex + 1] ?? newParent);
							}
						}}
						className="select"
					>
						{taxaRanksWithData.slice(0, -1).map((r) => (
							<option key={r}>{r}</option>
						))}
					</select>
				</fieldset>

				<fieldset className="fieldset p-0">
					<legend className="fieldset-legend">Outer ring:</legend>

					<select value={childRank} onChange={(e) => setChildRank(e.target.value as TaxonomicRank)} className="select">
						{taxaRanksWithData.slice(taxaRanksWithData.indexOf(parentRank) + 1).map((r) => (
							<option key={r}>{r}</option>
						))}
					</select>
				</fieldset>

				<ChartCopyButton ref={ref} />
			</div>

			<TaxonomySunburst
				ref={ref}
				assignsWithOccs={sortedAssigns}
				taxonomiesByName={taxonomiesByName}
				parentRank={parentRank}
				childRank={childRank}
			/>
		</div>
	);
}
