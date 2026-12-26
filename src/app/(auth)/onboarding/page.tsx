import { redirect } from "next/navigation";
import { optionalUser } from "@/lib/auth/session";
import { OnboardingForm } from "@/components/dashboard/OnboardingForm";
import { BrandLogo } from "@/components/ui/BrandLogo";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await optionalUser();
  if (!user) redirect("/login");
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-canvas px-4 py-12">
      <BrandLogo tone="light" href="/dashboard" />
      <OnboardingForm initialName={user.name ?? ""} />
    </div>
  );
}
