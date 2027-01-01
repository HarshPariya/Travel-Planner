import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/dashboard", "/trips", "/onboarding"];
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CSRF_EXEMPT_API_PREFIXES = ["/api/auth/", "/api/cron/"];

function isSameOriginMutation(request: NextRequest): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") return false;

  const origin = request.headers.get("origin");
  if (!origin) return true;

  const allowedOrigins = new Set<string>([request.nextUrl.origin]);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    try {
      allowedOrigins.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid env value here; validated in env.ts
    }
  }
  try {
    return allowedOrigins.has(new URL(origin).origin);
  } catch {
    return false;
  }
}

/**
 * Next.js 16 proxy boundary:
 * - Blocks cross-site mutating API calls (CSRF defense-in-depth alongside SameSite=Lax cookies).
 * - Optimistic session-cookie redirect for protected page routes.
 * Full auth, RBAC, and ownership checks still run server-side inside every page and Route Handler.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/api/") &&
    MUTATING_METHODS.has(request.method) &&
    !CSRF_EXEMPT_API_PREFIXES.some((prefix) => pathname.startsWith(prefix)) &&
    !isSameOriginMutation(request)
  ) {
    return NextResponse.json({ error: "Cross-origin request blocked.", code: "CSRF_BLOCKED" }, { status: 403 });
  }

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isProtected) {
    const hasSessionCookie =
      request.cookies.has("__Secure-authjs.session-token") ||
      request.cookies.has("authjs.session-token");

    if (!hasSessionCookie) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*", "/dashboard/:path*", "/trips/:path*", "/onboarding/:path*"],
};
