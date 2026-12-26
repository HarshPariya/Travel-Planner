import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { SettingsManager } from "@/components/dashboard/SettingsManager";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  await connectDb();
  const profile = await Models.User.findById(user.id).lean();
  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Account</p>
        <h1 className="mt-1 font-serif text-3xl font-normal tracking-tight text-ink">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Defaults auto-fill into every new trip — export your data or remove your account anytime.
        </p>
      </div>
      <SettingsManager
        initial={{
          name: profile?.name ?? user.name ?? "",
          homeCity: profile?.homeCity ?? "",
          preferredCurrency: profile?.preferredCurrency ?? "USD",
          preferredTravelStyle: profile?.preferredTravelStyle ?? "balanced",
          dietaryNotes: profile?.dietaryNotes ?? "",
        }}
      />
    </div>
  );
}
