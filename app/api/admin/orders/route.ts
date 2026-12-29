import { prisma } from "@/prisma/prisma-client";
import { apiError } from "@/shared/lib/api-error";
import { requireAdmin } from "@/shared/lib/require-admin";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Admin-only list of the latest orders. No personal data: no name, email, phone, address, items or token.
export async function GET() {
	const admin = await requireAdmin();

	if (admin.response) {
		return admin.response;
	}

	try {
		const orders = await prisma.order.findMany({
			select: {
				id: true,
				status: true,
				totalAmount: true,
				createdAt: true,
			},
			orderBy: { createdAt: "desc" },
			take: 20,
		});

		return NextResponse.json(orders);
	} catch (error) {
		console.error("[ADMIN_ORDERS_GET] Server error", error);
		return apiError(500, "INTERNAL_ERROR", "Internal server error");
	}
}
