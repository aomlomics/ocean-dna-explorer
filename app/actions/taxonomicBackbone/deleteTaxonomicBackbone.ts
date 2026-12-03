"use server";

import type { TaxonomicBackboneModel } from "@/app/generated/prisma/models/TaxonomicBackbone";
import { prisma } from "@/app/helpers/prisma";
import { handlePrismaError } from "@/app/helpers/queries";
import type { NetworkPacket } from "@/types/globals";
import { GLOBAL_SERVER_ERROR, RolePermissions } from "@/types/objects";
import { auth } from "@clerk/nextjs/server";

export default async function deleteTaxonomicBackboneAction(id: TaxonomicBackboneModel["id"]): Promise<NetworkPacket> {
	try {
		const { userId, sessionClaims } = await auth();
		const role = sessionClaims?.metadata?.role;

		if (!userId) {
			return { statusMessage: "error", error: "Must be logged in." };
		}

		if (!role || !RolePermissions[role].includes("manageDatabase")) {
			return { statusMessage: "error", error: "Invalid role." };
		}

		await prisma.taxonomicBackbone.delete({
			where: {
				id
			}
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
