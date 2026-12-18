"use server";

import type { AssignmentModel, OccurrenceModel } from "@/app/generated/prisma/models";
import { addToHistory } from "@/app/helpers/actions/actions";
import { parseOccurrencesFile } from "@/app/helpers/actions/analysis";
import { prisma } from "@/app/helpers/prisma";
import { createProgressStream } from "@/app/helpers/progress";
import {
	connectFeatsToSamples,
	connectHierarchiesToSamples,
	connectTaxaToSamples,
	disconnectFeatsFromSamples,
	disconnectHierarchiesFromSamples,
	disconnectTaxaFromSamples,
	handlePrismaError,
	PRISMA_PARAM_LIMIT,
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
	project_id: OccurrenceModel["project_id"],
	analysis_run_name: OccurrenceModel["analysis_run_name"]
) {
	const { userId, sessionClaims, getToken } = await auth();
	const role = sessionClaims?.metadata.role;

	if (!userId || !role || !RolePermissions[role].includes("contribute")) {
		await stream.error("Unauthorized");
		return;
	}

	try {
		const dbAnalysis = await prisma.analysis.findUnique({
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
				Assignments: {
					select: {
						featureid: true,
						taxonomy: true
					}
				},
				rankOrder: true,
				assay_name: true,
				editHistory: true,
				occurrenceFileUrl_ODE: true,
				occurrenceFileChecksum_ODE: true
			}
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
			parseResult = await parseOccurrencesFile({
				channel: { stream, url },
				project_id,
				analysis_run_name,
				features: dbAnalysis.Assignments,
				oldChecksum: dbAnalysis.occurrenceFileChecksum_ODE || undefined
			});
			if (!parseResult) {
				return;
			}
		} catch {
			return;
		}

		const { occurrences, occurrencesMd5, libIds } = parseResult;

		await stream.message("Occurrences successfully parsed into database format. Parsing data into database.", 75);

		await prisma.$transaction(
			async (tx) => {
				//check that submitted libraries belong to this project and assay
				const dbLibraries = await tx.library.findMany({
					where: {
						project_id,
						assay_name: dbAnalysis.assay_name,
						lib_id: {
							in: libIds
						}
					},
					select: {
						lib_id: true
					}
				});

				//check whether any submitted libraries are missing
				if (libIds.length !== dbLibraries.length) {
					const dbLibIdSet = new Set(dbLibraries.map((lib) => lib.lib_id));
					const invalidLibIds = libIds.filter((lib_id) => !dbLibIdSet.has(lib_id));

					if (invalidLibIds.length) {
						if (invalidLibIds.length === 1) {
							throw new AppError(
								`A library in occurrence file is invalid. The invalid lib_id is "${invalidLibIds[0]}".`
							);
						} else {
							throw new AppError(
								`Some libraries in occurrence file are invalid. The invalid lib_ids are ${invalidLibIds
									.map((lib_id, i) => (i === invalidLibIds.length - 1 ? `and "${lib_id}"` : `"${lib_id}"`))
									.join(", ")}.`
							);
						}
					}
				}

				await stream.message("All checks passed.", 80);

				//fetch existing occurrences before modifying them
				const oldOccurrences = await tx.occurrence.findMany({
					where: {
						project_id,
						analysis_run_name
					},
					select: {
						id: true,
						lib_id: true,
						featureid: true,
						Assignment: {
							select: {
								taxonomy: true
							}
						}
					}
				});

				//identify occurrences that are no longer present
				const getOccKey = (lib_id: OccurrenceModel["lib_id"], featureid: OccurrenceModel["featureid"]) =>
					`${lib_id}\0${featureid}`;

				const incomingOccKeys = new Set(occurrences.map((occ) => getOccKey(occ.lib_id, occ.featureid)));

				const removedOccurrences = oldOccurrences.filter(
					(occ) => !incomingOccKeys.has(getOccKey(occ.lib_id, occ.featureid))
				);

				//map removed lib_id -> taxonomy relationships
				const removedTaxaByLibId = removedOccurrences.reduce(
					(acc, occ) => {
						(acc[occ.lib_id] ??= new Set()).add(occ.Assignment.taxonomy);
						return acc;
					},
					{} as Record<OccurrenceModel["lib_id"], Set<AssignmentModel["taxonomy"]>>
				);

				//map featureid -> taxonomy
				const taxaByFeat = Object.fromEntries(
					dbAnalysis.Assignments.map((assign) => [assign.featureid, assign.taxonomy])
				) as Record<AssignmentModel["featureid"], AssignmentModel["taxonomy"]>;

				//map new lib_id -> taxonomy relationships
				const taxaByLibId = occurrences.reduce(
					(acc, occ) => {
						const taxonomy = taxaByFeat[occ.featureid];

						if (taxonomy) {
							(acc[occ.lib_id] ??= new Set()).add(taxonomy);
						}

						return acc;
					},
					{} as Record<OccurrenceModel["lib_id"], Set<AssignmentModel["taxonomy"]>>
				);

				//insert new occurrences
				const newOccurrences = await tx.occurrence.createManyAndReturn({
					data: occurrences,
					skipDuplicates: true
				});

				await stream.message("New entries successfully added to database.", 85);

				//update existing occurrences
				const insertedOccKeys = new Set(newOccurrences.map((occ) => getOccKey(occ.lib_id, occ.featureid)));

				await updateManyRaw(
					tx,
					"occurrence",
					occurrences.filter((occ) => !insertedOccKeys.has(getOccKey(occ.lib_id, occ.featureid)))
				);

				//connect new Sample relationships
				await connectFeatsToSamples(tx, project_id, occurrences);
				await connectTaxaToSamples(tx, project_id, taxaByLibId);
				await connectHierarchiesToSamples(tx, project_id, dbAnalysis.rankOrder, taxaByLibId);

				await stream.message("Existing entries successfully updated in database.", 90);

				//delete obsolete occurrences
				if (removedOccurrences.length) {
					await tx.occurrence.deleteMany({
						where: {
							project_id,
							analysis_run_name,
							id: {
								in: removedOccurrences.map((occ) => occ.id)
							}
						}
					});
				}

				//disconnect Sample relationships no longer supported by remaining occurrences
				await disconnectFeatsFromSamples(tx, project_id, removedOccurrences);
				await disconnectTaxaFromSamples(tx, project_id, removedTaxaByLibId);
				await disconnectHierarchiesFromSamples(tx, project_id, dbAnalysis.rankOrder, removedTaxaByLibId);

				await stream.message("Removed entries successfully deleted in database.", 95);

				//update edit history
				const editHistory = addToHistory("analysis", editId, dbAnalysis.editHistory, [
					{
						field: "occurrenceFileUrl_ODE",
						oldValue: dbAnalysis.occurrenceFileUrl_ODE,
						newValue: url
					},
					{
						field: "occurrenceFileChecksum_ODE",
						oldValue: dbAnalysis.occurrenceFileChecksum_ODE,
						newValue: occurrencesMd5
					}
				]);

				//add occurrence file to analysis
				await tx.analysis.update({
					where: {
						project_id_analysis_run_name: {
							project_id,
							analysis_run_name
						}
					},
					data: {
						editHistory,
						occurrenceFileUrl_ODE: url,
						occurrenceFileChecksum_ODE: occurrencesMd5,
						Libraries: {
							set: []
						}
					}
				});

				//reconnect libraries in chunks
				const connectLibs = libIds.map((lib_id) => ({
					project_id_lib_id: {
						project_id,
						lib_id
					}
				}));

				const CHUNK_SIZE = Math.floor(PRISMA_PARAM_LIMIT / 2);

				for (let i = 0; i < connectLibs.length; i += CHUNK_SIZE) {
					await tx.analysis.update({
						where: {
							project_id_analysis_run_name: {
								project_id,
								analysis_run_name
							}
						},
						data: {
							Libraries: {
								connect: connectLibs.slice(i, i + CHUNK_SIZE)
							}
						}
					});
				}

				return true;
			},
			{ timeout: 5 * 60 * 1000 }
		);

		await stream.success("Success");

		//update diversities
		fetch(
			`${process.env.NEXT_PUBLIC_SERVER_URL}/analysis/${project_id}/${analysis_run_name}/afterSubmission?delete=true&skipBlast=true`,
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

export default async function occEditAction(
	url: string,
	editId: string,
	project_id: OccurrenceModel["project_id"],
	analysis_run_name: OccurrenceModel["analysis_run_name"]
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
