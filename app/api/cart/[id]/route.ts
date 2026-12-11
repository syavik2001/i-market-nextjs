import { prisma } from "@/prisma/prisma-client";
import { updateCartTotalAmount } from "@/shared/lib/update-cart-total-amount";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

// Принудительно делаем роут динамическим
export const dynamic = "force-dynamic";

// The upper bound is the Postgres integer limit: a larger id makes Prisma throw.
const itemIdSchema = z.coerce.number().int().min(1).max(2147483647);

const updateItemSchema = z.object({
	quantity: z.number().int().min(1).max(99),
});

// Always check that the token is present before calling this:
// Prisma ignores undefined filters, so an undefined token would match any cart.
const findOwnCartItem = (id: number, token: string) =>
	prisma.cartItem.findFirst({
		where: {
			id,
			cart: { token },
		},
	});

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
	try {
		const token = req.cookies.get("cartToken")?.value;

		if (!token) {
			return NextResponse.json({ error: "Cart token not found" }, { status: 401 });
		}

		const id = itemIdSchema.safeParse(params.id);

		if (!id.success) {
			return NextResponse.json({ error: "Invalid cart item id" }, { status: 400 });
		}

		const body = updateItemSchema.safeParse(await req.json().catch(() => null));

		if (!body.success) {
			return NextResponse.json({ error: "Invalid quantity" }, { status: 400 });
		}

		const cartItem = await findOwnCartItem(id.data, token);

		if (!cartItem) {
			return NextResponse.json({ error: "Cart item not found" }, { status: 404 });
		}

		await prisma.cartItem.update({
			where: {
				id: cartItem.id,
			},
			data: {
				quantity: body.data.quantity,
			},
		});

		const updatedUserCart = await updateCartTotalAmount(token);

		return NextResponse.json(updatedUserCart);
	} catch (error) {
		console.log("[CART_PATCH] Server error", error);
		return NextResponse.json({ message: "Не удалось обновить корзину" }, { status: 500 });
	}
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
	try {
		const token = req.cookies.get("cartToken")?.value;

		if (!token) {
			return NextResponse.json({ error: "Cart token not found" }, { status: 401 });
		}

		const id = itemIdSchema.safeParse(params.id);

		if (!id.success) {
			return NextResponse.json({ error: "Invalid cart item id" }, { status: 400 });
		}

		const cartItem = await findOwnCartItem(id.data, token);

		if (!cartItem) {
			return NextResponse.json({ error: "Cart item not found" }, { status: 404 });
		}

		await prisma.cartItem.delete({
			where: {
				id: cartItem.id,
			},
		});

		const updatedUserCart = await updateCartTotalAmount(token);

		return NextResponse.json(updatedUserCart);
	} catch (error) {
		console.log("[CART_DELETE] Server error", error);
		return NextResponse.json({ message: "Не удалось удалить корзину" }, { status: 500 });
	}
}
