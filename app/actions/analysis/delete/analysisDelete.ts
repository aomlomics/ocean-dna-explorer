"use server";

import type { AssignmentModel, OccurrenceModel } from "@/app/generated/prisma/models";
import type { AnalysisModel } from "@/app/generated/prisma/models/Analysis";
import { prisma } from "@/app/helpers/prisma";
import {
	disconnectFeatsFromSamples,
	disconnectHierarchiesFromSamples,
	disconnectTaxaFromSamples,
	handlePrismaError
} from "@/app/helpers/queries";
import { AnalysisSchema } from "@/prisma/generated/zod";
import type { NetworkPacket } from "@/types/globals";
import { AppError, GLOBAL_SERVER_ERROR, RolePermissions } from "@/types/objects";
import { auth } from "@clerk/nextjs/server";
import { del } from "@vercel/blob";
import z from "zod";

export default async function analysisDeleteAction(
	targetProject: AnalysisModel["project_id"],
	targetAnalysis: AnalysisModel["analysis_run_name"]
): Promise<NetworkPacket> {
	const { userId, sessionClaims } = await auth();
	const role = sessionClaims?.metadata.role;

	if (
		!userId ||
		!role ||
		!(RolePermissions[role].includes("contribute") || RolePermissions[role].includes("manageUsers"))
	) {
		return { statusMessage: "error", error: "Unauthorized" };
	}

	const parsed = z
		.object({
			project_id: AnalysisSchema.shape.project_id,
			analysis_run_name: AnalysisSchema.shape.analysis_run_name
		})
		.safeParse({ project_id: targetProject, analysis_run_name: targetAnalysis });
	if (!parsed.success) {
		//TODO: make more specific, since the schema is only a string, and not an object
		return {
			statusMessage: "error",
			error: parsed.error.issues
				? parsed.error.issues.map((issue) => issue.message).join(" ")
				: "Invalid analysis_run_name"
		};
	}
	const project_id = parsed.data.project_id;
	const analysis_run_name = parsed.data.analysis_run_name;

	try {
		const analysis = await prisma.$transaction(
			async (tx) => {
				const analysis = await prisma.analysis.findUnique({
					where: {
						project_id_analysis_run_name: {
							project_id,
							analysis_run_name
						}
					},
					select: {
						rankOrder: true,
						editHistory: true,
						analysisMetadataFileUrl_ODE: true,
						asvFileUrl_ODE: true,
						occurrenceFileUrl_ODE: true,
						Project: {
							select: {
								userIds: true
							}
						}
					}
				});

				if (!analysis) {
					throw new AppError(
						`No Analysis with project_id of "${project_id}" and analysis_run_name of "${analysis_run_name}" found.`
					);
				} else if (!analysis.Project.userIds.includes(userId) || !RolePermissions[role].includes("manageUsers")) {
					throw new AppError("Unauthorized action.");
				}
				const occurrences = await tx.occurrence.findMany({
					where: {
						project_id,
						analysis_run_name
					},
					select: {
						lib_id: true,
						featureid: true,
						Assignment: {
							select: {
								taxonomy: true
							}
						}
					}
				});

				//map removed lib_id -> taxonomy relationships
				const removedTaxaByLibId = occurrences.reduce(
					(acc, occ) => {
						(acc[occ.lib_id] ??= new Set()).add(occ.Assignment.taxonomy);
						return acc;
					},
					{} as Record<OccurrenceModel["lib_id"], Set<AssignmentModel["taxonomy"]>>
				);

				await tx.analysis.delete({
					where: {
						project_id_analysis_run_name: {
							project_id,
							analysis_run_name
						}
					}
				});

				//remove Sample relationships that don't exist in any analyses
				await disconnectFeatsFromSamples(tx, project_id, occurrences);
				await disconnectTaxaFromSamples(tx, project_id, removedTaxaByLibId);
				await disconnectHierarchiesFromSamples(tx, project_id, analysis.rankOrder, removedTaxaByLibId);

				return analysis;
			},
			{
				timeout: 0.5 * 60 * 1000
			}
		);

		await del([
			analysis.analysisMetadataFileUrl_ODE,
			analysis.asvFileUrl_ODE,
			analysis.occurrenceFileUrl_ODE,
			...(analysis.editHistory?.flatMap((edit) => edit.changes.map((c) => c.oldValue)) || [])
		]);

		return { statusMessage: "success" };
	} catch (err: any) {
		console.error(err);

		const prismaErr = handlePrismaError(err);
		if (prismaErr) {
			return prismaErr;
		}

		if (err instanceof AppError) {
			return { statusMessage: "error", error: err.message };
		}

		return { statusMessage: "error", error: GLOBAL_SERVER_ERROR };
	}
}
