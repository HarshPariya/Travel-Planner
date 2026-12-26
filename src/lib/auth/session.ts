import { cache } from "react";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth/config";
import { AppError } from "@/lib/security/errors";

export interface AuthenticatedUser {
  id: string;
  email?: string | null;
  name?: string | null;
  image?: string | null;
  role: "user" | "admin";
  onboarded: boolean;
}

async function hasSessionCookie(): Promise<boolean> {
  try {
    const store = await cookies();
    return store.has("__Secure-authjs.session-token") || store.has("authjs.session-token");
  } catch {
    return false;
  }
}

/**
 * Per-request memoized session lookup via React.cache().
 * Prevents duplicate MongoDB session queries when both layout.tsx and page.tsx read the user.
 * Skips DB round-trips entirely when no session cookie exists.
 */
export const optionalUser = cache(async (): Promise<AuthenticatedUser | null> => {
  if (!(await hasSessionCookie())) return null;
  try {
    const session = await auth();
    if (!session?.user?.id) return null;
    return {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      image: session.user.image,
      role: session.user.role ?? "user",
      onboarded: Boolean(session.user.onboarded),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("alert number 80") || msg.includes("tlsv1 alert internal error")) {
      console.warn(
        "[auth] Database/session unreachable (likely Atlas IP Access List / SSL alert 80). Check Atlas -> Network Access.",
      );
    } else {
      console.warn("[auth] optionalUser session lookup failed:", msg.slice(0, 160));
    }
    return null;
  }
});

/** Always retrieve identity server-side; never trust client-supplied userId fields. */
export async function requireUser(): Promise<AuthenticatedUser> {
  const user = await optionalUser();
  if (!user) throw new AppError("Authentication required.", 401, "UNAUTHORIZED");
  return user;
}

export async function requireAdmin(): Promise<AuthenticatedUser> {
  const user = await requireUser();
  if (user.role !== "admin") throw new AppError("Forbidden.", 403, "FORBIDDEN");
  return user;
}
