import { NextResponse } from "next/server";
import type { ZodTypeAny, z } from "zod";

// One error shape for every Route Handler:
// { error: { code, message, details? } } with the matching HTTP status.
export interface ApiErrorBody {
	error: {
		code: string;
		message: string;
		details?: unknown;
	};
}

export function apiError(status: number, code: string, message: string, details?: unknown) {
	const body: ApiErrorBody = { error: { code, message } };

	if (details !== undefined) {
		body.error.details = details;
	}

	return NextResponse.json(body, { status });
}

// safeParse the input; on failure return a ready 400 response with error.flatten() as details.
// Input values are never echoed back, only zod's messages.
export function parseOrError<S extends ZodTypeAny>(
	schema: S,
	input: unknown,
	message = "Invalid input",
): { data: z.output<S>; response?: never } | { data?: never; response: NextResponse<ApiErrorBody> } {
	const result = schema.safeParse(input);

	if (!result.success) {
		return { response: apiError(400, "VALIDATION_ERROR", message, result.error.flatten()) };
	}

	return { data: result.data };
}

// Malformed or missing JSON becomes undefined, so the schema reports a 400 instead of a 500.
export async function readJson(req: Request): Promise<unknown> {
	return req.json().catch(() => undefined);
}
