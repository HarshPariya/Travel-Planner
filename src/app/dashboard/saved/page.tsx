import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { SavedManager, type SavedPlaceItem } from "@/components/dashboard/SavedManager";

export const dynamic = "force-dynamic";

export default async function SavedPage() {
  const user = await requireUser();
  await connectDb();
  const docs = await Models.SavedPlace.find({ userId: user.id }).sort({ createdAt: -1 }).lean();
  const items: SavedPlaceItem[] = docs.map((d) => ({
    _id: String(d._id),
    kind: d.kind,
    title: d.title,
    location: d.location,
    sourceUrl: d.sourceUrl ?? undefined,
    priceHint: d.priceHint ?? undefined,
    currency: d.currency ?? undefined,
  }));

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Shortlist</p>
        <h1 className="mt-1 font-serif text-3xl font-normal tracking-tight text-ink">
          Saved Destinations &amp; Hotels
        </h1>
        <p className="mt-1 text-sm text-muted">
          Your personal shortlist across trips — launch a fresh itinerary from any saved place.
        </p>
      </div>
      <SavedManager initialItems={items} />
    </div>
  );
}
