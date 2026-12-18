"use server";

import type { AnalysisModel, AssignmentModel, OccurrenceModel, TagModel } from "@/app/generated/prisma/models";
import { parseAnalysisFiles } from "@/app/helpers/actions/analysis";
import { prisma } from "@/app/helpers/prisma";
import { type Channel, createProgressStream } from "@/app/helpers/progress";
import {
	connectFeatsToSamples,
	connectHierarchiesToSamples,
	connectTaxaToSamples,
	handlePrismaError,
	PRISMA_PARAM_LIMIT
} from "@/app/helpers/queries";
import { validateBlobs } from "@/app/helpers/withDb";
import { AppError, GLOBAL_SERVER_ERROR, RolePermissions } from "@/types/objects";
import { auth } from "@clerk/nextjs/server";
import { del } from "@vercel/blob";

async function doSubmit(
	analysisChannel: Channel,
	assignmentsChannel: Channel,
	occurrencesChannel: Channel,
	rankOrder: AnalysisModel["rankOrder"],
	trusted: AnalysisModel["trusted"],
	tagNames: TagModel["tagName"][]
) {
	const { userId, sessionClaims, getToken } = await auth();
	const role = sessionClaims?.metadata.role;

	if (!userId || !role || !RolePermissions[role].includes("contribute")) {
		await analysisChannel.stream.error("Unauthorized");
		return;
	}

	const backbone = await prisma.taxonomicBackbone.findUnique({
		where: {
			rankOrder
		},
		select: {
			rankOrder: true
		}
	});
	if (!backbone) {
		await analysisChannel.stream.error(`Taxonomic Backbone with rankOrder of "${rankOrder}" does not exist.`);
		return;
	}

	let parseResult;
	try {
		parseResult = await parseAnalysisFiles({
			analysisChannel,
			assignmentsChannel,
			occurrencesChannel,
			rankOrder,
			trusted
		});
		if (!parseResult) {
			return;
		}
	} catch {
		return;
	}

	try {
		const { analysis, features, hierarchyByTaxonomy, assignments, occurrences, libIds } = parseResult;

		await analysisChannel.stream.message(
			"All files successfully parsed into database format. Parsing data into database.",
			75
		);
		await assignmentsChannel.stream.message(
			"All files successfully parsed into database format. Parsing data into database.",
			75
		);
		await occurrencesChannel.stream.message(
			"All files successfully parsed into database format. Parsing data into database.",
			75
		);

		//error checks
		const { dbProject, dbAssay, dbLibraries, dbTags, dbOccs } = await prisma.$transaction(
			async (tx) => {
				const dbProject = await tx.project.findUnique({
					where: {
						project_id: analysis.project_id
					},
					select: {
						userIds: true
					}
				});

				const dbAssay = await tx.assay.findUnique({
					where: {
						assay_name: analysis.assay_name
					},
					select: {
						assay_name: true
					}
				});

				const dbLibraries = await tx.library.findMany({
					where: {
						project_id: analysis.project_id,
						assay_name: analysis.assay_name,
						lib_id: {
							in: Array.from(libIds)
						}
					},
					select: {
						lib_id: true
					}
				});

				const dbTags = await tx.tag.findMany({
					where: {
						tagName: {
							in: tagNames
						}
					},
					select: {
						tagName: true
					}
				});

				const dbOccs = await tx.occurrence.findMany({
					where: {
						project_id: analysis.project_id,
						lib_id: {
							in: Array.from(libIds)
						},
						featureid: {
							in: features.map((f) => f.featureid)
						},
						Analysis: {
							trusted: true
						}
					},
					distinct: ["analysis_run_name"],
					select: {
						analysis_run_name: true
					}
				});

				return { dbProject, dbAssay, dbLibraries, dbTags, dbOccs };
			},
			{ timeout: 0.5 * 60 * 1000 }
		);

		//check if project exists and has user's id
		if (!dbProject) {
			await analysisChannel.stream.error(`Project with project_id of "${analysis.project_id}" does not exist.`);
			return;
		} else if (!dbProject.userIds.includes(userId)) {
			await analysisChannel.stream.error(
				`Permission denied for adding analysis to Project with project_id of "${analysis.project_id}". Please contact submission owner with a request to be added to the Project.`
			);
			return;
		}

		//check if assay is valid
		if (!dbAssay) {
			await analysisChannel.stream.error(`The Assay with assay_name of "${analysis.assay_name}" does not exist.`);
			return;
		}

		//check if any provided tags are missing from database query
		if (tagNames.length !== dbTags.length) {
			const invalidTagNames = tagNames.filter((tn) => !dbTags.some((tag) => tag.tagName === tn));

			if (invalidTagNames.length) {
				if (invalidTagNames.length === 1) {
					await analysisChannel.stream.error(`A tag is invalid. The invalid tagName is "${invalidTagNames[0]}".`);
				} else {
					await analysisChannel.stream.error(
						`Some tags are invalid. The invalid tagNames are ${invalidTagNames
							.map((tagName, i) => (i === invalidTagNames.length - 1 ? `and "${tagName}"` : `"${tagName}"`))
							.join(invalidTagNames.length === 2 ? " " : ", ")}.`
					);
				}
				return;
			}
		}

		await analysisChannel.stream.message("All checks successful.", 80);

		//check if any provided libraries are missing from database query
		if (libIds.length !== dbLibraries.length) {
			const invalidLibIds = [] as string[];
			for (const lib_id of libIds) {
				if (!dbLibraries.some((lib) => lib.lib_id === lib_id)) {
					invalidLibIds.push(lib_id);
				}
			}

			if (invalidLibIds.length) {
				if (invalidLibIds.length === 1) {
					await occurrencesChannel.stream.error(
						`A library in occurrence file is invalid. The invalid lib_id is "${invalidLibIds[0]}".`
					);
				} else {
					await occurrencesChannel.stream.error(
						`Some libraries in occurrence file are invalid. The invalid lib_ids are ${invalidLibIds
							.map((lib_id, i) => (i === invalidLibIds.length - 1 ? `and "${lib_id}"` : `"${lib_id}"`))
							.join(", ")}.`
					);
				}
				return;
			}
		}

		await occurrencesChannel.stream.message("All checks successful.", 80);

		const connectLibs = libIds.map((lib_id) => ({
			project_id_lib_id: { project_id: analysis.project_id, lib_id }
		}));
		const hierarchies = Object.values(hierarchyByTaxonomy);
		const connectHiers = hierarchies.map((hier) => ({
			where: {
				rankOrder_taxonomy: {
					rankOrder,
					taxonomy: hier.taxonomy
				}
			},
			create: hier
		}));

		//check if any libraries have another trusted analysis with shared features
		const trustedWithSharedFeatures = new Set(dbOccs.map((occ) => occ.analysis_run_name));

		//map taxonomies to the lib_id (sample) they were found in
		const taxaByFeat = {} as Record<AssignmentModel["featureid"], AssignmentModel["taxonomy"]>;
		for (const a of assignments) {
			taxaByFeat[a.featureid] = a.taxonomy;
		}
		const taxaByLibId = occurrences.reduce(
			(acc, occ) => {
				(acc[occ.lib_id] ??= new Set()).add(taxaByFeat[occ.featureid]!);
				return acc;
			},
			{} as Record<OccurrenceModel["lib_id"], Set<AssignmentModel["taxonomy"]>>
		);

		//submission
		await prisma.$transaction(
			async (tx) => {
				await tx.feature.createMany({
					data: features,
					skipDuplicates: true
				});

				await tx.taxonomy.createMany({
					data: Object.keys(hierarchyByTaxonomy).map((taxonomy) => ({ taxonomy })),
					skipDuplicates: true
				});

				await tx.analysis.create({
					//@ts-expect-error issue with Json database type
					data: {
						...analysis,
						Tags: {
							connect: dbTags
						}
					}
				});

				//connect libraries in chunks
				for (let i = 0; i < connectLibs.length; i += PRISMA_PARAM_LIMIT / 2) {
					await tx.analysis.update({
						where: {
							project_id_analysis_run_name: {
								project_id: analysis.project_id,
								analysis_run_name: analysis.analysis_run_name
							}
						},
						data: {
							Libraries: {
								connect: connectLibs.slice(i, i + PRISMA_PARAM_LIMIT / 2)
							}
						}
					});
				}

				await connectFeatsToSamples(tx, analysis.project_id, occurrences);

				await connectTaxaToSamples(tx, analysis.project_id, taxaByLibId);

				//connect hierarchies in chunks
				for (let i = 0; i < connectHiers.length; i += PRISMA_PARAM_LIMIT / 2) {
					await tx.analysis.update({
						where: {
							project_id_analysis_run_name: {
								project_id: analysis.project_id,
								analysis_run_name: analysis.analysis_run_name
							}
						},
						data: {
							TaxonomicHierarchies: {
								connectOrCreate: connectHiers.slice(i, i + PRISMA_PARAM_LIMIT / 2)
							}
						}
					});
				}

				await connectHierarchiesToSamples(tx, analysis.project_id, rankOrder, taxaByLibId);

				await tx.assignment.createMany({
					data: assignments
				});

				await tx.occurrence.createMany({
					data: occurrences
				});

				if (trustedWithSharedFeatures.size) {
					await tx.analysis.updateMany({
						where: {
							project_id: analysis.project_id,
							analysis_run_name: {
								in: Array.from(trustedWithSharedFeatures)
							}
						},
						data: {
							trusted: false
						}
					});
				}
			},
			{
				timeout: 10 * 60 * 1000
			}
		);

		// await prisma.$transaction([
		// 	prisma.analysis.create({
		// 		//@ts-expect-error issue with Json database type
		// 		data: {
		// 			...analysis,
		// 			Tags: {
		// 				connect: dbTags
		// 			}
		// 		}
		// 	}),
		// 	prisma.feature.createMany({
		// 		data: features,
		// 		skipDuplicates: true
		// 	}),
		// 	prisma.taxonomy.createMany({
		// 		data: taxonomies,
		// 		skipDuplicates: true
		// 	}),
		// 	prisma.assignment.createMany({
		// 		data: assignments
		// 	}),
		// 	prisma.occurrence.createMany({
		// 		data: occurrences
		// 	}),
		// 	...(otherTrusted.length
		// 		? [
		// 				prisma.analysis.updateMany({
		// 					where: {
		// 						analysis_run_name: {
		// 							in: otherTrusted
		// 						}
		// 					},
		// 					data: {
		// 						trusted: false
		// 					}
		// 				})
		// 			]
		// 		: [])
		// ]);

		await analysisChannel.stream.success("Analysis sucessfully uploaded to database.");
		await assignmentsChannel.stream.success("Features, Taxonomies, and Assignments successfully uploaded to database.");
		await occurrencesChannel.stream.success("Occurrences successfully uploaded to database.");

		fetch(
			`${process.env.NEXT_PUBLIC_SERVER_URL}/analysis/${analysis.project_id}/${analysis.analysis_run_name}/afterSubmission`,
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
			await analysisChannel.stream.error(prismaErr.error);
			await assignmentsChannel.stream.error(prismaErr.error);
			await occurrencesChannel.stream.error(prismaErr.error);
		} else {
			const message = err instanceof AppError ? err.message : GLOBAL_SERVER_ERROR;
			await analysisChannel.stream.error(message);
			await assignmentsChannel.stream.error(message);
			await occurrencesChannel.stream.error(message);
		}
	}
}

export default async function analysisSubmitAction(
	analysisFileUrl: AnalysisModel["analysisMetadataFileUrl_ODE"],
	assignmentsFileUrl: AnalysisModel["asvFileUrl_ODE"],
	occurrencesFileUrl: AnalysisModel["occurrenceFileUrl_ODE"],
	rankOrder: AnalysisModel["rankOrder"],
	trusted: AnalysisModel["trusted"],
	tagNames: TagModel["tagName"][]
) {
	const analysisStream = createProgressStream();
	const assignmentsStream = createProgressStream();
	const occurrencesStream = createProgressStream();

	try {
		await validateBlobs([analysisFileUrl, assignmentsFileUrl, occurrencesFileUrl]);
	} catch (err) {
		console.error(err);

		const message = err instanceof AppError ? err.message : GLOBAL_SERVER_ERROR;
		await analysisStream.error(message);
		await assignmentsStream.error(message);
		await occurrencesStream.error(message);

		await analysisStream.close();
		await assignmentsStream.close();
		await occurrencesStream.close();

		return [analysisStream.readable, assignmentsStream.readable, occurrencesStream.readable];
	}

	doSubmit(
		{ url: analysisFileUrl, stream: analysisStream },
		{ url: assignmentsFileUrl, stream: assignmentsStream },
		{ url: occurrencesFileUrl, stream: occurrencesStream },
		rankOrder,
		trusted,
		tagNames
	).then(async (success) => {
		await analysisStream.close();
		await assignmentsStream.close();
		await occurrencesStream.close();

		if (!success) {
			await del([analysisFileUrl, assignmentsFileUrl, occurrencesFileUrl]);
		}
	});

	return [analysisStream.readable, assignmentsStream.readable, occurrencesStream.readable];
}
