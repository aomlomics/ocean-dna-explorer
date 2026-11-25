import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { trustedPrisma } from "@/app/helpers/prisma";
import AssayPhyloPic from "@/app/components/assay/AssayPhyloPic";
import DashCard, { DashCardInfoButton, type DashCardInfo } from "../dataSummary/DashCard";
import { AnalysisIcon, AssayIcon, ProjectIcon } from "@/app/components/icons";
import { exploreUrl } from "@/app/helpers/utils";
import SubmissionPager from "@/app/components/home/SubmissionPager";
import AnalysisPager from "@/app/components/home/AnalysisPager";

// How many of the newest projects can be paged through.
const LATEST_PROJECT_COUNT = 10;
// Caps keep every slide a similar height so the page below doesn't jump while paging.
const MAX_ASSAYS_SHOWN = 6;
// How many analysis rows show per page in a project's analyses card.
const ANALYSES_PER_PAGE = 5;

const submissionOrder = [{ dateSubmitted: "desc" as const }, { id: "desc" as const }];

function formatSubmitted(date: Date) {
	return date.toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric"
	});
}

// Fetches the newest projects along with their analyses (newest first) in a single query.
async function getLatestProjects() {
	return trustedPrisma.project.findMany({
		orderBy: submissionOrder,
		take: LATEST_PROJECT_COUNT,
		select: {
			project_id: true,
			project_name: true,
			institution: true,
			assay_type: true,
			dateSubmitted: true,
			projectDescription: true,
			imageFileUrl_ODE: true,
			AssayPreps: {
				select: {
					assay_name: true,
					Assay: { select: { target_gene: true } }
				}
			},
			Analyses: {
				orderBy: submissionOrder,
				select: {
					analysis_run_name: true,
					assay_name: true,
					trusted: true,
					Assay: { select: { target_gene: true } }
				}
			}
		}
	});
}

type LatestProject = Awaited<ReturnType<typeof getLatestProjects>>[number];

export default async function DataSummaryHighlights() {
	const projects = await getLatestProjects();

	return (
		<section className="w-full space-y-6 pt-10">
			<h2 className="text-center text-2xl font-semibold leading-tight text-base-content sm:text-3xl">
				Latest Submissions
			</h2>

			{projects.length ? (
				<SubmissionPager slides={projects.map((project) => <ProjectSlide key={project.project_id} project={project} />)} />
			) : (
				<EmptySubmissionCard />
			)}
		</section>
	);
}

// One project with its analyses beside it.
function ProjectSlide({ project }: { project: LatestProject }) {
	return (
		<div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-2 lg:gap-6">
			<DashCard padding="none" className="h-full" bodyClassName="flex flex-col">
				<LatestProjectCard project={project} />
			</DashCard>
			<DashCard padding="none" className="h-full" bodyClassName="flex flex-col">
				<ProjectAnalysesCard project={project} />
			</DashCard>
		</div>
	);
}

function CompactAssayChip({ assay_name, target_gene }: { assay_name: string; target_gene: string }) {
	return (
		<Link
			href={exploreUrl({ table: "assay", assay_name })}
			className="flex w-fit max-w-full items-center gap-2 rounded-lg bg-base-300/60 px-2 py-1.5 transition-colors hover:bg-base-300"
		>
			<span className="relative flex size-8 shrink-0 items-center justify-center">
				<Suspense fallback={<span className="loading loading-spinner loading-xs text-primary/60" aria-hidden="true" />}>
					<AssayPhyloPic assay_name={assay_name} />
				</Suspense>
			</span>
			<span className="text-left text-sm leading-snug">
				<span className="font-semibold text-base-content">{target_gene}</span>
				<span className="text-base-content/40"> · </span>
				<span className="wrap-break-word text-base-content/75">{assay_name}</span>
			</span>
		</Link>
	);
}

function LatestProjectCard({ project }: { project: LatestProject }) {
	const info: DashCardInfo = {
		title: "Recent project",
		description:
			"Newest projects submitted to ODE, most recent first. Use the arrows to move to an older project; its analyses are shown alongside.",
		links: [
			{ label: "View project", href: exploreUrl({ table: "project", project_id: project.project_id }) },
			{ label: "Browse all projects", href: "/explore/project" }
		]
	};
	const imageUrl = project.imageFileUrl_ODE;
	const assays = dedupeAssays(
		project.AssayPreps.map((ap) => ({ assay_name: ap.assay_name, target_gene: ap.Assay.target_gene }))
	);
	const hiddenAssayCount = assays.length - MAX_ASSAYS_SHOWN;

	return (
		<div className="relative flex h-full flex-col">
			<div className="absolute top-3 right-3 z-20 rounded-full bg-base-200/90">
				<DashCardInfoButton info={info} />
			</div>
			<div className="relative h-36 w-full shrink-0 overflow-hidden sm:h-40">
				{imageUrl ? (
					<>
						<Image
							src={imageUrl}
							alt={project.project_name}
							fill
							className="object-cover"
							sizes="(min-width: 1024px) 40rem, 100vw"
						/>
						<div
							className="pointer-events-none absolute inset-0 bg-linear-to-b from-transparent from-40% to-base-200"
							aria-hidden
						/>
					</>
				) : (
					<div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-base-300/40 text-base-content">
						<ProjectIcon className="size-14! h-14! w-14! text-base-content" />
						<span className="text-sm">No project image</span>
					</div>
				)}
			</div>
			<div className="flex flex-1 flex-col gap-3 px-5 pt-4 pb-5 text-left sm:px-6 sm:pb-6">
				<div className="flex items-start gap-3">
					<ProjectIcon className="size-10! h-10! w-10! shrink-0 text-primary" />
					<div className="min-w-0">
						<h3
							className="wrap-break-word text-xl font-semibold leading-tight tracking-tight text-base-content"
							title={project.project_id}
						>
							{project.project_id}
						</h3>
						<p className="mt-0.5 wrap-break-word text-base font-medium leading-snug text-base-content/80">
							{project.project_name}
						</p>
					</div>
				</div>

				<p className="line-clamp-3 text-sm leading-relaxed text-base-content/65">
					{project.projectDescription ?? "No project description was provided in this submission."}
				</p>

				<dl className="grid grid-cols-2 gap-3 text-xs">
					<div className="min-w-0">
						<dt className="mb-0.5 text-[10px] font-semibold tracking-wider text-base-content/70 uppercase">
							Institution
						</dt>
						<dd className="truncate text-base-content/85" title={project.institution ?? undefined}>
							{project.institution || "—"}
						</dd>
					</div>
					<div className="min-w-0">
						<dt className="mb-0.5 text-[10px] font-semibold tracking-wider text-base-content/70 uppercase">
							Assay type
						</dt>
						<dd className="truncate text-base-content/85">{project.assay_type || "—"}</dd>
					</div>
					<div className="min-w-0">
						<dt className="mb-0.5 text-[10px] font-semibold tracking-wider text-base-content/70 uppercase">
							Submitted
						</dt>
						<dd className="text-base-content/85">
							<time dateTime={project.dateSubmitted.toISOString()}>{formatSubmitted(project.dateSubmitted)}</time>
						</dd>
					</div>
				</dl>

				<div>
					<AssayLabel plural={assays.length !== 1} />
					<div className="grid min-h-28 grid-cols-2 content-start justify-items-start gap-1.5">
						{assays.slice(0, MAX_ASSAYS_SHOWN).map((a) => (
							<CompactAssayChip key={a.assay_name} assay_name={a.assay_name} target_gene={a.target_gene} />
						))}
					</div>
					{hiddenAssayCount > 0 ? (
						<Link
							href={exploreUrl({ table: "project", project_id: project.project_id })}
							className="mt-1.5 inline-block text-xs text-primary hover:underline"
						>
							+{hiddenAssayCount} more {hiddenAssayCount === 1 ? "assay" : "assays"}
						</Link>
					) : null}
				</div>
				<div className="mt-auto">
					<Link
						href={exploreUrl({ table: "project", project_id: project.project_id })}
						className="btn btn-sm btn-primary"
					>
						View project
					</Link>
				</div>
			</div>
		</div>
	);
}

function ProjectAnalysesCard({ project }: { project: LatestProject }) {
	const total = project.Analyses.length;
	const info: DashCardInfo = {
		title: "Project analyses",
		description:
			"Analysis runs for the project shown beside this card, newest first. Use the arrows to see more. Trusted runs have been reviewed by the ODE team.",
		links: [
			{ label: "View project", href: exploreUrl({ table: "project", project_id: project.project_id }) },
			{ label: "Browse all analyses", href: "/explore/analysis" }
		]
	};

	return (
		<div className="relative flex h-full flex-col gap-4 px-5 pt-4 pb-5 text-left sm:px-6 sm:pb-6">
			<div className="absolute top-3 right-3 z-20 rounded-full bg-base-200/90">
				<DashCardInfoButton info={info} />
			</div>

			<div className="flex items-center gap-3 pr-10 pt-3">
				<AnalysisIcon className="size-10! h-10! w-10! shrink-0 text-primary" />
				<h3 className="min-w-0 wrap-break-word text-2xl font-semibold leading-snug text-base-content">
					{total === 1 ? "1 Analysis" : `${total} Analyses`}
				</h3>
			</div>

			{total ? (
				<AnalysisPager
					pageSize={ANALYSES_PER_PAGE}
					project_id={project.project_id}
					analyses={project.Analyses.map((analysis) => ({
						analysis_run_name: analysis.analysis_run_name,
						assay_name: analysis.assay_name,
						target_gene: analysis.Assay.target_gene,
						trusted: analysis.trusted
					}))}
				/>
			) : (
				<p className="text-sm text-base-content/60">No analyses have been submitted for this project yet.</p>
			)}

			<div className="mt-auto flex justify-end">
				<Link
					href={exploreUrl({ table: "project", project_id: project.project_id })}
					className="btn btn-sm btn-primary"
				>
					View project
				</Link>
			</div>
		</div>
	);
}

function EmptySubmissionCard() {
	return (
		<DashCard className="w-full">
			<div className="h-44 sm:h-52 flex items-center justify-center text-sm text-base-content/60">
				No project submissions yet.
			</div>
		</DashCard>
	);
}

function AssayLabel({ plural = false }: { plural?: boolean }) {
	return (
		<div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-base-content/70 uppercase">
			<AssayIcon className="size-6! h-6! w-6! shrink-0 text-base-content" />
			{plural ? "Assays" : "Assay"}
		</div>
	);
}

function dedupeAssays<T extends { assay_name: string }>(list: T[]): T[] {
	const seen = new Set<string>();
	const out: T[] = [];
	for (const a of list) {
		if (seen.has(a.assay_name)) continue;
		seen.add(a.assay_name);
		out.push(a);
	}
	return out;
}
