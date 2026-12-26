import { notFound, redirect } from "next/navigation";
import { optionalUser } from "@/lib/auth/session";
import { getOwnedTrip } from "@/server/repositories/trips";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { ResultsDashboard } from "@/components/itinerary/ResultsDashboard";
import type { TravelPlanV1 } from "@/ai/schemas/plan";
import { isValidObjectId } from "@/lib/security/sanitize";

export const dynamic = "force-dynamic";

export default async function TripPlanOverviewPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const user = await optionalUser();
  const { tripId } = await params;
  if (!user) redirect(`/login?callbackUrl=/trips/${tripId}/plan`);
  if (!isValidObjectId(tripId)) notFound();

  let owned;
  try {
    owned = await getOwnedTrip(user.id, tripId);
  } catch {
    notFound();
  }

  const plan = (owned.latestItinerary?.plan as TravelPlanV1 | undefined) ?? null;
  if (!plan || owned.trip.status === "planning" || owned.trip.status === "draft" || owned.trip.status === "queued") {
    redirect(`/trips/${tripId}`);
  }

  await connectDb();
  const [messages, intents, reservations, proposals] = await Promise.all([
    Models.Conversation.find({ tripId, userId: user.id }).sort({ createdAt: 1 }).limit(80).lean(),
    Models.BookingIntent.find({ tripId, userId: user.id }).sort({ createdAt: -1 }).limit(20).lean(),
    Models.Reservation.find({ tripId, userId: user.id }).sort({ createdAt: -1 }).limit(50).lean(),
    Models.ReplanProposal.find({ tripId, userId: user.id, status: "pending" }).sort({ createdAt: -1 }).limit(5).lean(),
  ]);

  return (
    <ResultsDashboard
      trip={{
        _id: String(owned.trip._id),
        title: owned.trip.title,
        origin: owned.trip.origin,
        destinations: owned.trip.destinations,
        departureDate: owned.trip.departureDate,
        returnDate: owned.trip.returnDate ?? undefined,
        totalDays: owned.trip.totalDays,
        status: owned.trip.status,
        latestVersion: owned.trip.latestVersion ?? 0,
      }}
      plan={plan}
      messages={messages.map((m) => ({
        _id: String(m._id),
        role: m.role,
        content: m.content,
        appliedVersion: m.appliedVersion ?? undefined,
        scopedAgents: m.scopedAgents,
      }))}
      versions={owned.versions.map((v) => ({
        version: v.version,
        label: v.label,
        createdAt: new Date(v.createdAt).toISOString(),
      }))}
      bookingIntents={intents.map((b) => ({
        _id: String(b._id),
        itemTitle: b.itemTitle,
        provider: b.provider,
        status: b.status,
        bookingUrl: b.bookingUrl ?? undefined,
      }))}
      reservations={reservations.map((r) => ({
        _id: String(r._id),
        kind: r.kind,
        title: r.title,
        provider: r.provider,
        bookingReference: r.bookingReference ?? undefined,
        status: r.status,
        checkInOrStart: r.checkInOrStart ?? undefined,
        checkOutOrEnd: r.checkOutOrEnd ?? undefined,
        cancellationDeadline: r.cancellationDeadline ?? undefined,
        amountPaid: r.amountPaid ?? 0,
        currency: r.currency ?? "INR",
        bookingUrl: r.bookingUrl ?? undefined,
        notes: r.notes ?? undefined,
        verificationSource: r.verificationSource ?? "user_reported",
      }))}
      replanProposals={proposals.map((p) => ({
        _id: String(p._id),
        trigger: p.trigger as "flight_delayed" | "rain_disruption" | "skip_activity" | "slower_pace" | "extend_trip",
        summary: p.summary,
        affectedDays: p.affectedDays ?? [],
        unaffectedDays: p.unaffectedDays ?? [],
        changes: (p.changes ?? []).map((c) => ({
          dayNumber: c.dayNumber,
          title: c.title,
          originalTime: c.originalTime,
          proposedTime: c.proposedTime,
          note: c.note,
        })),
        reservationImpacts: p.reservationImpacts ?? [],
        costDelta: p.costDelta ?? 0,
        travelMinutesDelta: p.travelMinutesDelta ?? 0,
        status: p.status,
      }))}
    />
  );
}
