import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/dashboard", "/trips", "/onboarding"];

/**
 * Next.js 16 proxy boundary (lightweight optimistic cookie check only).
 * Full session & ownership verification happens server-side in pages and Route Handlers.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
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
  matcher: ["/dashboard/:path*", "/trips/:path*", "/onboarding/:path*"],
};
