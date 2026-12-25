import { prisma } from "@/prisma/prisma-client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

// Принудительно делаем роут динамическим
export const dynamic = "force-dynamic";

const CODE_TTL_MS = 15 * 60 * 1000;

const verifyQuerySchema = z.object({
	userId: z.coerce.number().int().min(1).max(2147483647),
	code: z.string().regex(/^\d{6}$/),
});

export async function GET(req: NextRequest) {
	try {
		const parsed = verifyQuerySchema.safeParse({
			userId: req.nextUrl.searchParams.get("userId"),
			code: req.nextUrl.searchParams.get("code"),
		});

		if (!parsed.success) {
			return NextResponse.json({ error: "Invalid code" }, { status: 400 });
		}

		const { userId, code } = parsed.data;

		// The code is valid only together with the user it was issued to.
		const verificationCode = await prisma.verificationCode.findUnique({
			where: { userId_code: { userId, code } },
		});

		if (!verificationCode) {
			return NextResponse.json({ error: "Invalid code" }, { status: 400 });
		}

		if (Date.now() - verificationCode.createdAt.getTime() > CODE_TTL_MS) {
			return NextResponse.json(
				{ error: "Code expired. Register again to get a new code" },
				{ status: 400 },
			);
		}

		await prisma.$transaction([
			prisma.user.update({
				where: { id: userId },
				data: { verified: new Date() },
			}),
			prisma.verificationCode.delete({
				where: { id: verificationCode.id },
			}),
		]);

		return NextResponse.redirect(new URL("/?verified", req.url));
	} catch (error) {
		console.error("[VERIFY_GET] Server error", error);
		return NextResponse.json({ error: "Internal server error" }, { status: 500 });
	}
}
