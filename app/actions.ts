"use server";

import { prisma } from "@/prisma/prisma-client";
import { PayOrderTemplate } from "@/shared/components";
import { VerificationUserTemplate } from "@/shared/components/shared/email-temapltes/verification-user";
import { CheckoutFormValues } from "@/shared/constants";
import { createPayment, sendEmail } from "@/shared/lib";
import { getUserSession } from "@/shared/lib/get-user-session";
import { OrderStatus, Prisma } from "@prisma/client";
import { hashSync } from "bcrypt";
import { cookies } from "next/headers";
import { randomInt } from "crypto";

export async function createOrder(data: CheckoutFormValues) {
	try {
		const cookieStore = cookies();
		const cartToken = cookieStore.get("cartToken")?.value;

		if (!cartToken) {
			throw new Error("Cart token not found");
		}

		/* Находим корзину по токену */
		const userCart = await prisma.cart.findFirst({
			include: {
				user: true,
				items: {
					include: {
						ingredients: true,
						productItem: {
							include: {
								product: true,
							},
						},
					},
				},
			},
			where: {
				token: cartToken,
			},
		});

		/* Если корзина не найдена возращаем ошибку */
		if (!userCart) {
			throw new Error("Cart not found");
		}

		/* Если корзина пустая возращаем ошибку */
		if (userCart?.totalAmount === 0) {
			throw new Error("Cart is empty");
		}

		/* Создаем заказ */
		const order = await prisma.order.create({
			data: {
				token: cartToken,
				fullName: data.firstName + " " + data.lastName,
				email: data.email,
				phone: data.phone,
				address: data.address,
				comment: data.comment,
				totalAmount: userCart.totalAmount,
				status: OrderStatus.PENDING,
				items: JSON.stringify(userCart.items),
			},
		});

		/* Очищаем корзину */
		await prisma.cart.update({
			where: {
				id: userCart.id,
			},
			data: {
				totalAmount: 0,
			},
		});

		await prisma.cartItem.deleteMany({
			where: {
				cartId: userCart.id,
			},
		});

		const paymentData = await createPayment({
			amount: order.totalAmount,
			orderId: order.id,
			description: "Оплата заказа #" + order.id,
		});

		if (!paymentData) {
			throw new Error("Payment data not found");
		}

		await prisma.order.update({
			where: {
				id: order.id,
			},
			data: {
				paymentId: paymentData.id,
			},
		});

		const paymentUrl = paymentData.url;
		if (!paymentUrl) {
			throw new Error("Payment URL is missing");
		}
		await sendEmail(
			data.email,
			"Next Pizza / Оплатите заказ #" + order.id,
			PayOrderTemplate({
				orderId: order.id,
				totalAmount: order.totalAmount,
				paymentUrl,
			}),
		);

		return paymentUrl;
	} catch (err) {
		console.log("[CreateOrder] Server error", err);
	}
}

export async function updateUserInfo(body: Prisma.UserUpdateInput) {
	try {
		const currentUser = await getUserSession();

		if (!currentUser) {
			throw new Error("Пользователь не найден");
		}

		const findUser = await prisma.user.findFirst({
			where: {
				id: Number(currentUser.id),
			},
		});

		await prisma.user.update({
			where: {
				id: Number(currentUser.id),
			},
			data: {
				fullName: body.fullName,
				email: body.email,
				password: body.password ? hashSync(body.password as string, 10) : findUser?.password,
			},
		});
	} catch (err) {
		console.log("Error [UPDATE_USER]", err);
		throw err;
	}
}

// Not exported on purpose: every export of a "use server" file is a public endpoint.
async function sendVerificationCode(userId: number, email: string) {
	const code = randomInt(100000, 1000000).toString();

	await prisma.verificationCode.upsert({
		where: { userId },
		create: { userId, code },
		// @default(now()) applies only on create; reset it so the new code is not already expired.
		update: { code, createdAt: new Date() },
	});

	await sendEmail(
		email,
		"Next Pizza / 📝 Подтверждение регистрации",
		VerificationUserTemplate({ userId, code }),
	);
}

export async function registerUser(body: Prisma.UserCreateInput) {
	try {
		const user = await prisma.user.findFirst({
			where: {
				email: body.email,
			},
		});

		if (user) {
			if (user.verified) {
				throw new Error("Пользователь уже существует");
			}

			// Unverified email: send a fresh code. Name and password stay as stored,
			// otherwise anyone could re-register this email with their own password.
			await sendVerificationCode(user.id, user.email);
			return;
		}

		const createdUser = await prisma.user.create({
			data: {
				fullName: body.fullName,
				email: body.email,
				password: hashSync(body.password, 10),
			},
		});

		await sendVerificationCode(createdUser.id, createdUser.email);
	} catch (err) {
		console.log("Error [CREATE_USER]", err);
		throw err;
	}
}
