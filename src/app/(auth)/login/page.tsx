import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft, ShieldCheck, CheckCircle2 } from "lucide-react";
import { signIn } from "@/lib/auth/config";
import { optionalUser } from "@/lib/auth/session";
import { getIntegrationStatus } from "@/lib/env";
import { safeRelativeRedirect } from "@/lib/security/sanitize";
import { Button } from "@/components/ui/primitives";
import { BrandLogo } from "@/components/ui/BrandLogo";

const ERROR_MESSAGES: Record<string, string> = {
  OAuthAccountNotLinked: "This email is already linked to another sign-in method.",
  AccessDenied: "Sign-in access was denied. Try again with an approved Google account.",
  Configuration: "We couldn’t complete your sign-in right now. Please try again in a moment.",
  Default: "Authentication could not be completed. Please try again.",
};

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}) {
  const user = await optionalUser();
  const params = await searchParams;
  const callbackUrl = safeRelativeRedirect(params.callbackUrl, "/dashboard");
  if (user) redirect(callbackUrl);

  const status = getIntegrationStatus();
  const errMsg = params.error ? (ERROR_MESSAGES[params.error] ?? ERROR_MESSAGES.Default) : null;

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-12">
      {/* Editorial photography panel */}
      <aside className="relative hidden overflow-hidden bg-obsidian text-canvas lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:col-span-7">
        <Image
          src="https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1400&q=85"
          alt="Kyoto street at golden hour"
          fill
          priority
          sizes="58vw"
          className="object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/45 to-obsidian/30" />

        <BrandLogo tone="overlay" className="relative z-10 w-fit" />

        <div className="relative z-10 max-w-lg space-y-6">
          <blockquote className="font-serif text-4xl leading-[1.15] tracking-tight text-white xl:text-5xl">
            Every journey deserves <em className="text-[#f0c79e]">verified research</em>, not guesswork.
          </blockquote>
          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-white/15 pt-5 text-xs text-white/80">
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-[#7fd1be]" /> 10 AI travel specialists</span>
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-[#7fd1be]" /> Live planning updates</span>
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-[#7fd1be]" /> Cited sources only</span>
          </div>
        </div>
      </aside>

      {/* Sign-in atelier panel */}
      <main className="flex flex-col justify-between px-6 py-10 sm:px-12 lg:col-span-6 lg:px-16 xl:col-span-5">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-medium text-muted transition-colors hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Meridian
          </Link>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Private Studio</span>
        </div>

        <div className="mx-auto my-12 w-full max-w-sm">
          <div className="mb-6 lg:hidden">
            <BrandLogo tone="light" />
          </div>

          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Welcome back</p>
          <h1 className="mt-2 font-serif text-4xl leading-tight tracking-tight text-ink">
            Enter your travel studio
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Sign in with Google to save itineraries, stream live agent research, and revisit every version securely.
          </p>

          {errMsg && (
            <div role="alert" className="mt-6 flex items-start gap-2.5 rounded-xl border border-[#ecc0c0] bg-[#fceaea] p-3.5 text-xs leading-relaxed text-[#7c2020]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errMsg}</span>
            </div>
          )}

          {!status.googleAuth && (
            <div className="mt-6 rounded-xl border border-[#edd0a8] bg-[#fdf3e7] p-3.5 text-xs leading-relaxed text-[#7c4814]">
              Google sign-in is currently unavailable. Please try again later.
            </div>
          )}

          <form
            className="mt-8"
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: callbackUrl });
            }}
          >
            <Button
              type="submit"
              variant="outline"
              size="lg"
              disabled={!status.googleAuth}
              className="w-full justify-center border-obsidian/20 bg-surface text-ink hover:border-obsidian/45 hover:bg-sand/40"
            >
              <GoogleMark />
              Continue with Google
            </Button>
          </form>

          <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
            <span>Your account, saved trips, and personal preferences stay completely private.</span>
          </p>
        </div>

        <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted/80">
          Meridian · Crafted for thoughtful travel
        </p>
      </main>
    </div>
  );
}
