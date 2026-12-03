"use server";

import { seedAssays } from "../helpers/queries";
import { auth } from "@clerk/nextjs/server";
import { RolePermissions } from "@/types/objects";
import { prisma } from "../helpers/prisma";

export default async function seedDatabaseAction() {
	const { userId, sessionClaims } = await auth();
	const role = sessionClaims?.metadata?.role;

	try {
		if (!userId || !role || !RolePermissions[role].includes("manageDatabase")) {
			throw new Error("Unauthorized");
		}

		await seedAssays(prisma);

		const existingBackbones = await prisma.taxonomicBackbone.findMany();
		if (!existingBackbones.length) {
			await prisma.taxonomicBackbone.create({
				data: {
					refDb: "TEST_BACKBONE",
					rankOrder: ["kingdom", "phylum", "class", "order", "family", "genus", "species"]
				}
			});
		}
	} catch (err) {
		console.error(err);
		throw err;
	}
}
