import Image from "next/image";
import Link from "next/link";
import { AssayPrepIcon, ProjectIcon } from "@/app/components/icons";
import { DashCardInfoButton } from "@/app/components/dataSummary/DashCard";
import { exploreUrl } from "@/app/helpers/utils";

type AssayPrepsCardProps = {
	assay_name: string;
	projects: {
		project_id: string;
		imageFileUrl_ODE: string | null;
	}[];
	className?: string;
};

const assayPrepsInfo = {
	description:
		"These are the projects that use this assay. Each project ran the assay with its own lab protocol, called an AssayPrep: the instruments, reagents, and PCR conditions used.",
	links: [{ label: "Browse all AssayPreps", href: "/explore/assayPrep" }]
};

export default function AssayPrepsCard({ assay_name, projects, className = "" }: AssayPrepsCardProps) {
	return (
		<div className={["group bg-base-200 rounded-xl p-5", className].join(" ")}>
			<div className="flex items-start justify-between gap-4 mb-4">
				<h2 className="flex items-center gap-2 text-base sm:text-lg font-semibold text-base-content/80 transition-colors group-hover:text-base-content">
					<ProjectIcon className="size-6! shrink-0 text-primary" />
					Projects using this Assay
				</h2>
				<DashCardInfoButton info={assayPrepsInfo} />
			</div>
			{projects.length > 0 ? (
				<div className="divide-y divide-base-content/10">
					{projects.map((project) => (
						<div key={project.project_id} className="flex items-center gap-4 py-4 first:pt-0 last:pb-0">
							<div className="relative w-16 h-16 shrink-0 overflow-hidden rounded-lg bg-base-300/40 text-primary shadow-sm">
								{project.imageFileUrl_ODE ? (
									<Image
										src={project.imageFileUrl_ODE}
										alt={`Cover image for the ${project.project_id} project.`}
										fill
										sizes="64px"
										className="object-cover"
									/>
								) : (
									<div className="flex h-full w-full items-center justify-center">
										<ProjectIcon className="size-10!" />
									</div>
								)}
							</div>
							<div className="min-w-0 flex-1">
								<Link
									href={exploreUrl({ table: "project", project_id: project.project_id })}
									className="block font-medium text-lg text-base-content hover:text-primary break-all"
								>
									{project.project_id}
								</Link>
								<Link
									href={exploreUrl({ table: "assayPrep", project_id: project.project_id, assay_name })}
									className="mt-1 flex items-center gap-2 text-sm text-base-content/70 hover:text-primary"
								>
									<AssayPrepIcon className="size-5! shrink-0 text-primary" />
									View AssayPrep
								</Link>
							</div>
						</div>
					))}
				</div>
			) : (
				<p className="text-sm text-base-content/60 italic">No AssayPreps listed yet.</p>
			)}
		</div>
	);
}
