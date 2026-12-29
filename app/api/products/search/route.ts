import { prisma } from "@/prisma/prisma-client";
import { NextRequest, NextResponse } from "next/server";
import { createSearchVariants } from "@/shared/lib/search-text";
import { searchQuerySchema } from "@/shared/schemas/product";

// Принудительно делаем роут динамическим
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
	try {
		// searchParams.get() returns null for a missing param; default("") only applies to undefined.
		const parsed = searchQuerySchema.safeParse({
			query: req.nextUrl.searchParams.get("query") ?? undefined,
		});

		if (!parsed.success) {
			return NextResponse.json(
				{
					error: {
						code: "VALIDATION_ERROR",
						message: "Invalid search query",
						details: parsed.error.flatten(),
					},
				},
				{ status: 400 },
			);
		}

		if (!parsed.data.query) {
			return NextResponse.json([]);
		}

		const cleanQuery = parsed.data.query.toLowerCase();

		// Создаем варианты поиска
		const searchVariants = createSearchVariants(cleanQuery);

		// Используем Prisma для поиска
		const products = await prisma.product.findMany({
			where: {
				OR: [
					...searchVariants.map((variant) => ({
						searchName: {
							contains: variant,
							mode: "insensitive" as const,
						},
					})),
					...searchVariants.map((variant) => ({
						searchNameEn: {
							contains: variant,
							mode: "insensitive" as const,
						},
					})),
					...searchVariants.map((variant) => ({
						name: {
							contains: variant,
							mode: "insensitive" as const,
						},
					})),
					...searchVariants.map((variant) => ({
						nameEn: {
							contains: variant,
							mode: "insensitive" as const,
						},
					})),
					...searchVariants.map((variant) => ({
						category: {
							OR: [
								{ name: { contains: variant, mode: "insensitive" as const } },
								{ nameEn: { contains: variant, mode: "insensitive" as const } },
							],
						},
					})),
					...searchVariants.map((variant) => ({
						ingredients: {
							some: {
								OR: [
									{ name: { contains: variant, mode: "insensitive" as const } },
									{ nameEn: { contains: variant, mode: "insensitive" as const } },
								],
							},
						},
					})),
				],
			},
			include: {
				ingredients: true,
				items: true,
			},
			take: 30,
		});

		// Убираем дубликаты
		const uniqueProducts = products.filter(
			(product, index, self) => index === self.findIndex((p) => p.id === product.id),
		);

		// Умная сортировка релевантности:
		// 1. Название начинается с вводимого слова (на англ или укр)
		// 2. Наличие прямых совпадений по подстрокам
		uniqueProducts.sort((a, b) => {
			const nameAEn = (a.nameEn ?? "").toLowerCase();
			const nameAUk = a.name.toLowerCase();
			const nameBEn = (b.nameEn ?? "").toLowerCase();
			const nameBUk = b.name.toLowerCase();

			const startsA =
				nameAEn.startsWith(cleanQuery) ||
				nameAUk.startsWith(cleanQuery) ||
				searchVariants.some((v) => nameAEn.startsWith(v) || nameAUk.startsWith(v));

			const startsB =
				nameBEn.startsWith(cleanQuery) ||
				nameBUk.startsWith(cleanQuery) ||
				searchVariants.some((v) => nameBEn.startsWith(v) || nameBUk.startsWith(v));

			if (startsA && !startsB) return -1;
			if (!startsA && startsB) return 1;

			return 0;
		});

		return NextResponse.json(uniqueProducts.slice(0, 6));
	} catch (error) {
		console.error("Search error:", error);
		return NextResponse.json({ error: "Search failed" }, { status: 500 });
	}
}
