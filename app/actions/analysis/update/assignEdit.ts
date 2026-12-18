"use server";

import type { AssignmentModel, OccurrenceModel } from "@/app/generated/prisma/models";
import { addToHistory } from "@/app/helpers/actions/actions";
import { parseAssignmentsFile } from "@/app/helpers/actions/analysis";
import { prisma } from "@/app/helpers/prisma";
import { createProgressStream } from "@/app/helpers/progress";
import {
	connectHierarchiesToSamples,
	connectTaxaToSamples,
	disconnectHierarchiesFromSamples,
	disconnectTaxaFromSamples,
	handlePrismaError,
	updateManyRaw
} from "@/app/helpers/queries";
import { validateBlobs } from "@/app/helpers/withDb";
import type { ProgressStream } from "@/types/globals";
import { AppError, GLOBAL_SERVER_ERROR, RolePermissions } from "@/types/objects";
import { auth } from "@clerk/nextjs/server";
import { del } from "@vercel/blob";

async function doEdit(
	stream: ProgressStream,
	url: string,
	editId: string,
	project_id: AssignmentModel["project_id"],
	analysis_run_name: AssignmentModel["analysis_run_name"]
) {
	const { userId, sessionClaims, getToken } = await auth();
	const role = sessionClaims?.metadata.role;

	if (!userId || !role || !RolePermissions[role].includes("contribute")) {
		await stream.error("Unauthorized");
		return;
	}

	try {
		const { dbAnalysis, dbBackbone } = await prisma.$transaction(async (tx) => {
			const dbAnalysis = await tx.analysis.findUnique({
				where: {
					project_id_analysis_run_name: {
						project_id,
						analysis_run_name
					}
				},
				select: {
					Project: {
						select: {
							userIds: true
						}
					},
					rankOrder: true,
					editHistory: true,
					analysisMetadataFileChecksum_ODE: true,
					asvFileUrl_ODE: true,
					asvFileChecksum_ODE: true
				}
			});

			let dbBackbone;
			if (dbAnalysis) {
				dbBackbone = await tx.taxonomicBackbone.findUnique({
					where: {
						rankOrder: dbAnalysis.rankOrder
					},
					select: {
						rankOrder: true
					}
				});
			}

			return { dbAnalysis, dbBackbone };
		});

		if (!dbAnalysis) {
			await stream.error(
				`No Analysis with project_id of "${project_id}" and analysis_run_name of "${analysis_run_name}" found.`
			);
			return;
		} else if (!dbAnalysis.Project.userIds.includes(userId)) {
			await stream.error("Unauthorized action.");
			return;
		}

		let parseResult;
		try {
			parseResult = await parseAssignmentsFile({
				channel: { stream, url },
				project_id,
				analysis_run_name,
				rankOrder: dbBackbone!.rankOrder,
				oldChecksum: dbAnalysis.analysisMetadataFileChecksum_ODE
			});
			if (!parseResult) {
				return;
			}
		} catch {
			return;
		}

		const { features, hierarchyByTaxonomy, assignments, assignmentsMd5 } = parseResult;

		await stream.message("Assignments successfully parsed into database format. Parsing data into database.", 75);

		const hierarchies = Object.values(hierarchyByTaxonomy);
		const taxonomies = Object.keys(hierarchyByTaxonomy);
		const featureids = new Set(features.map((feat) => feat.featureid));

		await prisma.$transaction(
			async (tx) => {
				//get existing occurrence -> assignment relationships before updating assignments
				const oldOccurrences = await tx.occurrence.findMany({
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

				//add new
				const newFeatures = await tx.feature.createManyAndReturn({
					data: features,
					skipDuplicates: true,
					select: {
						featureid: true
					}
				});

				const newTaxonomies = await tx.taxonomy.createManyAndReturn({
					data: taxonomies.map((taxonomy) => ({ taxonomy })),
					skipDuplicates: true,
					select: {
						taxonomy: true
					}
				});

				const newHierarchies = await tx.taxonomicHierarchy.createManyAndReturn({
					data: hierarchies,
					skipDuplicates: true,
					select: {
						taxonomy: true
					}
				});

				const newAssignments = await tx.assignment.createManyAndReturn({
					data: assignments,
					skipDuplicates: true,
					select: {
						analysis_run_name: true,
						featureid: true
					}
				});

				await stream.message("New entries successfully added to database.", 85);

				//update old
				const newFeaturesSet = new Set(newFeatures.map((f) => f.featureid));
				await updateManyRaw(
					tx,
					"feature",
					features.filter((feat) => !newFeaturesSet.has(feat.featureid))
				);

				const newTaxonomiesSet = new Set(newTaxonomies.map((t) => t.taxonomy));
				await updateManyRaw(
					tx,
					"taxonomy",
					taxonomies.filter((taxa) => !newTaxonomiesSet.has(taxa)).map((taxonomy) => ({ taxonomy }))
				);

				const newHierarchiesSet = new Set(newHierarchies.map((h) => h.taxonomy));
				await updateManyRaw(
					tx,
					"taxonomicHierarchy",
					hierarchies.filter((hier) => !newHierarchiesSet.has(hier.taxonomy))
				);

				const newAssignmentsSet = new Set(newAssignments.map((a) => a.featureid));
				await updateManyRaw(
					tx,
					"assignment",
					assignments.filter((a) => !newAssignmentsSet.has(a.featureid))
				);

				const newTaxaByFeat = assignments.reduce(
					(acc, assign) => {
						acc[assign.featureid] = assign.taxonomy;
						return acc;
					},
					{} as Record<AssignmentModel["featureid"], AssignmentModel["taxonomy"]>
				);

				const taxaByLibId = oldOccurrences.reduce(
					(acc, occ) => {
						const taxonomy = newTaxaByFeat[occ.featureid];

						if (taxonomy) {
							(acc[occ.lib_id] ??= new Set()).add(taxonomy);
						}

						return acc;
					},
					{} as Record<OccurrenceModel["lib_id"], Set<AssignmentModel["taxonomy"]>>
				);

				//connect new relationships
				await connectTaxaToSamples(tx, project_id, taxaByLibId);
				await connectHierarchiesToSamples(tx, project_id, dbAnalysis.rankOrder, taxaByLibId);

				await stream.message("Existing entries successfully updated in database.", 90);

				//delete unused
				//rely on cron to delete unused features and taxonomies
				const currAssigns = await tx.assignment.findMany({
					where: {
						project_id,
						analysis_run_name
					},
					select: {
						id: true,
						featureid: true
					}
				});

				const assignIdsToDelete = currAssigns.reduce((acc, assign) => {
					if (!featureids.has(assign.featureid)) {
						acc.push(assign.id);
					}
					return acc;
				}, [] as number[]);

				await tx.assignment.deleteMany({
					where: {
						project_id,
						analysis_run_name,
						id: {
							in: assignIdsToDelete
						}
					}
				});

				//map removed lib_id -> taxonomy relationships
				const oldTaxaByLibId = oldOccurrences.reduce(
					(acc, occ) => {
						(acc[occ.lib_id] ??= new Set()).add(occ.Assignment.taxonomy);
						return acc;
					},
					{} as Record<OccurrenceModel["lib_id"], Set<AssignmentModel["taxonomy"]>>
				);

				const newTaxaByLibId = oldOccurrences.reduce(
					(acc, occ) => {
						const taxonomy = newTaxaByFeat[occ.featureid];

						if (taxonomy) {
							(acc[occ.lib_id] ??= new Set()).add(taxonomy);
						}

						return acc;
					},
					{} as Record<OccurrenceModel["lib_id"], Set<AssignmentModel["taxonomy"]>>
				);

				const removedTaxaByLibId = {} as Record<OccurrenceModel["lib_id"], Set<AssignmentModel["taxonomy"]>>;

				for (const [lib_id, oldTaxa] of Object.entries(oldTaxaByLibId)) {
					const newTaxa = newTaxaByLibId[lib_id] ?? new Set();

					const removed = new Set([...oldTaxa].filter((taxonomy) => !newTaxa.has(taxonomy)));

					if (removed.size) {
						removedTaxaByLibId[lib_id] = removed;
					}
				}

				//remove relationships that are not in any other analyses
				await disconnectTaxaFromSamples(tx, project_id, removedTaxaByLibId);
				await disconnectHierarchiesFromSamples(tx, project_id, dbAnalysis.rankOrder, removedTaxaByLibId);

				await stream.message("Removed entries successfully deleted in database.", 95);

				const editHistory = addToHistory("analysis", editId, dbAnalysis.editHistory, [
					{
						field: "asvFileUrl_ODE",
						oldValue: dbAnalysis.asvFileUrl_ODE,
						newValue: url
					},
					{
						field: "asvFileChecksum_ODE",
						oldValue: dbAnalysis.asvFileChecksum_ODE,
						newValue: assignmentsMd5
					}
				]);

				//add asv file to analysis
				await tx.analysis.update({
					where: {
						project_id_analysis_run_name: {
							project_id,
							analysis_run_name
						}
					},
					data: {
						editHistory,
						asvFileUrl_ODE: url,
						asvFileChecksum_ODE: assignmentsMd5
					}
				});
			},
			{ timeout: 5 * 60 * 1000 }
		);

		await stream.success("Success");

		//update BLAST databases
		fetch(
			`${process.env.NEXT_PUBLIC_SERVER_URL}/analysis/${project_id}/${analysis_run_name}/afterSubmission?delete=true&skipDiversities=true`,
			{
				method: "POST",
				headers: {
					Authorization: "Bearer " + (await getToken({ expiresInSeconds: 60 })) //manually set expire time to get fresh token
				}
			}
		);

		return true;
	} catch (err: any) {
		console.error(err);

		const prismaErr = handlePrismaError(err);
		if (prismaErr) {
			await stream.error(prismaErr.error);
		} else if (err instanceof AppError) {
			await stream.error(err.message);
		} else {
			await stream.error(GLOBAL_SERVER_ERROR);
		}
	}
}

export default async function assignEditAction(
	url: string,
	editId: string,
	project_id: AssignmentModel["project_id"],
	analysis_run_name: AssignmentModel["analysis_run_name"]
) {
	const stream = createProgressStream();

	if (url) {
		try {
			await validateBlobs([url]);
		} catch (err) {
			console.error(err);
			await stream.error(err instanceof AppError ? err.message : GLOBAL_SERVER_ERROR);
			await stream.close();
			return stream.readable;
		}
	}

	doEdit(stream, url, editId, project_id, analysis_run_name).then(async (success) => {
		await stream.close();

		if (url && !success) {
			await del(url);
		}
	});

	return stream.readable;
}
