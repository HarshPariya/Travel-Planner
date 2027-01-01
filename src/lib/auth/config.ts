import NextAuth, { type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import { MongoDBAdapter } from "@auth/mongodb-adapter";
import { getEnv } from "@/lib/env";
import { getMongoClientPromise, isMongoConfigured } from "@/lib/db/mongo-client";
import { safeRelativeRedirect } from "@/lib/security/sanitize";

function buildConfig(): NextAuthConfig {
  const env = getEnv();
  const hasGoogle = Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET);
  const useDbAdapter = isMongoConfigured();

  const isProd = env.NODE_ENV === "production";
  // Never allow a predictable fallback secret in production (prevents cookie/session forgery).
  if (isProd && (!env.AUTH_SECRET || env.AUTH_SECRET.length < 16)) {
    throw new Error("AUTH_SECRET (>= 16 chars) must be configured in production.");
  }

  return {
    trustHost: true,
    secret: env.AUTH_SECRET || "dev-only-local-auth-secret-not-for-production",
    // Lazy client factory prevents unhandled rejection during module load / cold start
    adapter: useDbAdapter
      ? MongoDBAdapter((() => getMongoClientPromise()) as never, { databaseName: env.MONGODB_DB_NAME })
      : undefined,
    providers: hasGoogle
      ? [
          Google({
            clientId: env.AUTH_GOOGLE_ID,
            clientSecret: env.AUTH_GOOGLE_SECRET,
            authorization: { params: { prompt: "select_account", access_type: "offline", response_type: "code" } },
          }),
        ]
      : [],
    session: {
      strategy: useDbAdapter ? "database" : "jwt",
      maxAge: 60 * 60 * 24 * 7,
    },
    pages: {
      signIn: "/login",
      error: "/login",
      newUser: "/onboarding",
    },
    cookies: {
      sessionToken: {
        name: env.NODE_ENV === "production" ? "__Secure-authjs.session-token" : "authjs.session-token",
        options: {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          secure: env.NODE_ENV === "production",
        },
      },
    },
    callbacks: {
      async session({ session, user, token }) {
        if (session.user) {
          session.user.id = user?.id ?? (typeof token?.sub === "string" ? token.sub : "");
          session.user.role = user?.role ?? "user";
          session.user.onboarded = Boolean(user?.onboarded);
        }
        return session;
      },
      async redirect({ url, baseUrl }) {
        if (url.startsWith("/")) return `${baseUrl}${safeRelativeRedirect(url)}`;
        try {
          const target = new URL(url);
          if (target.origin === baseUrl) return url;
        } catch {
          // fall through
        }
        return `${baseUrl}/dashboard`;
      },
    },
    events: {
      async createUser({ user }) {
        const { logAudit, pushNotification } = await import("@/server/repositories/activity");
        await logAudit({ userId: user.id, action: "auth.user.created", resource: "user", resourceId: user.id });
        if (user.id) {
          await pushNotification({
            userId: user.id,
            title: "Welcome to Meridian",
            body: "Your travel studio is ready. Create your first trip anytime from the dashboard.",
            kind: "info",
            href: "/dashboard/trips/new",
          });
        }
      },
      async signIn({ user, account }) {
        const { logAudit } = await import("@/server/repositories/activity");
        await logAudit({
          userId: user.id,
          action: "auth.signin",
          resource: "session",
          meta: { provider: account?.provider ?? "unknown" },
        });
      },
      async signOut(message) {
        const { logAudit } = await import("@/server/repositories/activity");
        const userId = "session" in message ? message.session?.userId : message.token?.sub;
        await logAudit({ userId: userId ?? undefined, action: "auth.signout", resource: "session" });
      },
    },
    logger: {
      error(error) {
        const cause = error.cause as { err?: Error; message?: string } | Error | undefined;
        const nestedMsg =
          cause instanceof Error
            ? cause.message
            : cause && typeof cause === "object"
              ? `${cause.message ?? ""} ${cause.err?.message ?? ""}`
              : "";
        const combined = `${error.name} ${error.message} ${nestedMsg}`;
        if (
          combined.includes("alert number 80") ||
          combined.includes("tlsv1 alert internal error") ||
          combined.includes("AdapterError") ||
          combined.includes("SessionTokenError")
        ) {
          console.warn(
            "[auth] Database/session unreachable (likely MongoDB Atlas IP Access List / SSL alert 80). Check Atlas -> Network Access.",
          );
          return;
        }
        console.error(`[auth][error] ${error.name}:`, error.message);
      },
      warn(code) {
        console.warn(`[auth][warn] ${code}`);
      },
    },
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth(buildConfig);
