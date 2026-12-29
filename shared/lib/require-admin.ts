import { NextResponse } from "next/server";
import { apiError } from "./api-error";
import { getUserSession } from "./get-user-session";

type SessionUser = NonNullable<Awaited<ReturnType<typeof getUserSession>>>;

// Call at the top of every admin-only Route Handler:
//   const admin = await requireAdmin();
//   if (admin.response) return admin.response;
// The role comes from the session. The jwt callback in shared/constants/auth-options.ts reloads
// the user from the DB on every session read, so removing ADMIN in the DB takes effect at once.
export async function requireAdmin(): Promise<
	{ user: SessionUser; response?: never } | { user?: never; response: NextResponse }
> {
	const user = await getUserSession();

	if (!user) {
		return { response: apiError(401, "UNAUTHORIZED", "Sign in required") };
	}

	if (user.role !== "ADMIN") {
		return { response: apiError(403, "FORBIDDEN", "Admin role required") };
	}

	return { user };
}
