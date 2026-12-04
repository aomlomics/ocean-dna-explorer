"use client";

import type { TaxonomicHierarchyModel } from "@/app/generated/prisma/models";
import { RanksBySpecificity } from "@/types/objects";
import Link from "next/link";
import { useState } from "react";

export default function HierarchyDisplay({ hierarchies }: { hierarchies: TaxonomicHierarchyModel[] }) {
	const [index, setIndex] = useState(0);

	return (
		<div className="w-full h-full grid grid-cols-[auto_1fr_auto] justify-items-center items-center">
			<button
				className="btn btn-secondary rounded-full"
				aria-label="Previous Taxonomic Hierarchy"
				onClick={() => setIndex(index ? index - 1 : hierarchies.length - 1)}
				disabled={hierarchies.length < 2}
			>
				❮
			</button>

			<div className="relative flex flex-col w-full h-full">
				<h2>refDb: {hierarchies[index]!.refDb}</h2>
				{RanksBySpecificity.filter((rank) => hierarchies[index]![rank])
					.map((rank, i) => (
						<div key={rank} className="contents">
							<span className="text-sm font-semibold text-base-content">
								{rank.charAt(0).toUpperCase() + rank.slice(1)}
							</span>
							{!i ? (
								<span className={`text-sm font-medium text-base-content ${rank === "species" ? "italic" : ""}`}>
									{hierarchies[index]![rank]}
								</span>
							) : (
								<Link
									href={`/explore/taxonomy?${rank}=${hierarchies[index]![rank]}`}
									className="link link-hover text-sm font-medium link-primary"
								>
									{hierarchies[index]![rank]}
								</Link>
							)}
						</div>
					))
					.reverse()}
			</div>

			<button
				className="btn btn-secondary rounded-full"
				aria-label="Next Taxonomic Hierarchy"
				onClick={() => setIndex(index === hierarchies.length - 1 ? 0 : index + 1)}
				disabled={hierarchies.length < 2}
			>
				❯
			</button>
		</div>
	);
}
