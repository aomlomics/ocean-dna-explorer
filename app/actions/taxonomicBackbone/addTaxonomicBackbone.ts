"use server";

import type { TaxonomicBackboneModel } from "@/app/generated/prisma/models";
import { prisma } from "@/app/helpers/prisma";
import { handlePrismaError } from "@/app/helpers/queries";
import { TaxonomicBackboneOptionalDefaultsSchema } from "@/prisma/generated/zod";
import type { NetworkPacket } from "@/types/globals";
import { GLOBAL_SERVER_ERROR, RolePermissions, TaxonomicRanks } from "@/types/objects";
import { auth } from "@clerk/nextjs/server";

export default async function addTaxonomicBackboneAction(
	backbone: Omit<TaxonomicBackboneModel, "id">
): Promise<NetworkPacket> {
	try {
		const { userId, sessionClaims } = await auth();
		const role = sessionClaims?.metadata?.role;

		if (!userId) {
			return { statusMessage: "error", error: "Must be logged in." };
		}

		if (!role || !RolePermissions[role].includes("manageDatabase")) {
			return { statusMessage: "error", error: "Invalid role." };
		}

		const parsedBackbone = TaxonomicBackboneOptionalDefaultsSchema.parse(backbone);

		for (const rank of parsedBackbone.rankOrder.split(";")) {
			if (!TaxonomicRanks.find((r) => r === rank)) {
				return { statusMessage: "error", error: `Invalid rank in rankOder: ${rank}.` };
			}
		}

		await prisma.taxonomicBackbone.create({
			data: parsedBackbone
		});

		return { statusMessage: "success" };
	} catch (err: any) {
		console.error(err);

		const prismaErr = handlePrismaError(err);
		if (prismaErr) {
			return prismaErr;
		}

		return { statusMessage: "error", error: GLOBAL_SERVER_ERROR };
	}
}
