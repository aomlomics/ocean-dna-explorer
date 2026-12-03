import AddBackboneButton from "@/app/components/admin/backbones/AddBackboneButton";
import DeleteBackboneButton from "@/app/components/admin/backbones/DeleteBackboneButton";
import { prisma } from "@/app/helpers/prisma";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
	title: "Taxonomic Backbones"
};

export default async function AdminBackbones() {
	const backbones = await prisma.taxonomicBackbone.findMany({
		include: {
			Analyses: {
				select: {
					project_id: true,
					analysis_run_name: true
				}
			}
		}
	});

	return (
		<div className="space-y-6">
			<AddBackboneButton />

			<div className="space-y-2">
				<h2 className="text-xl font-semibold">Taxonomic Backbones</h2>
				<p className="text-sm opacity-70">
					{backbones.length} backbones{backbones.length === 1 ? "" : "s"} in database
				</p>
			</div>

			{backbones.length === 0 ? (
				<div className="alert">
					<span>No backbones found. Add one with the button above.</span>
				</div>
			) : (
				<div className="flex gap-5 flex-wrap">
					{backbones.map((bb) => (
						<div key={bb.id} className="card bg-base-200 p-2 shadow flex items-center gap-2">
							{bb.url ? (
								<Link href={bb.url} className="link link-primary link-hover">
									{bb.refDb}
								</Link>
							) : (
								<div>{bb.refDb}</div>
							)}

							<div>{bb.rankOrder.join(";")}</div>

							<span className="badge badge-ghost">
								{bb.Analyses.length} Analys{bb.Analyses.length === 1 ? "i" : "e"}s
							</span>

							<DeleteBackboneButton backbone={bb} />
						</div>
					))}
				</div>
			)}
		</div>
	);
}
