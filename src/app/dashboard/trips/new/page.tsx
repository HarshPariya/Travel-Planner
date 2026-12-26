import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { TripWizard } from "@/components/planner/TripWizard";

export const dynamic = "force-dynamic";

export default async function NewTripPage({
  searchParams,
}: {
  searchParams: Promise<{ dest?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  await connectDb();
  const profile = await Models.User.findById(user.id)
    .select("preferredCurrency homeCity preferredTravelStyle dietaryNotes")
    .lean();
  const initialDestination = params.dest?.trim().slice(0, 80) || "";
  return (
    <TripWizard
      defaultCurrency={profile?.preferredCurrency ?? "INR"}
      defaultOrigin={profile?.homeCity ?? ""}
      defaultTravelStyle={profile?.preferredTravelStyle ?? "balanced"}
      defaultFoodPreferences={profile?.dietaryNotes ?? ""}
      initialDestination={initialDestination}
    />
  );
}
