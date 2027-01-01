import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError } from "@/lib/security/errors";
import { isValidObjectId } from "@/lib/security/sanitize";
import type { TripInput } from "@/lib/validations/travel";
import type { TravelPlanV1 } from "@/ai/schemas/plan";
import { daysBetween, titleCasePlace } from "@/lib/utils/format";

function assertTripId(tripId: string) {
  if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
}

export async function createTripRecord(userId: string, input: TripInput) {
  await connectDb();
  const origin = titleCasePlace(input.origin);
  const destinations = input.destinations.map(titleCasePlace);
  const normalizedInput = { ...input, origin, destinations };
  const totalDays = daysBetween(input.departureDate, input.tripType === "one-way" ? null : input.returnDate || null);
  const title = input.title?.trim() || `${origin} → ${destinations.join(" → ")} (${totalDays}d)`;
  const trip = await Models.Trip.create({
    userId,
    title: title.slice(0, 140),
    origin,
    destinations,
    departureDate: input.departureDate,
    returnDate: input.returnDate || undefined,
    totalDays,
    status: "draft",
    currency: input.currency,
    budgetAmount: input.budgetAmount,
  });
  const tripId = String(trip._id);
  await Models.TripPreference.create({ tripId, userId, input: normalizedInput });
  return { tripId, trip: trip.toObject() };
}

export async function listUserTrips(userId: string, limit = 30) {
  await connectDb();
  return Models.Trip.find({ userId }).sort({ createdAt: -1 }).limit(Math.min(50, limit)).lean();
}

export async function getOwnedTrip(userId: string, tripId: string) {
  assertTripId(tripId);
  await connectDb();
  const trip = await Models.Trip.findOne({ _id: tripId, userId }).lean();
  if (!trip) throw new AppError("Trip not found.", 404, "NOT_FOUND");
  const pref = await Models.TripPreference.findOne({ tripId, userId }).lean();
  const latestItinerary = await Models.Itinerary.findOne({ tripId, userId }).sort({ version: -1 }).lean();
  const versions = await Models.Itinerary.find({ tripId, userId })
    .select("version label createdAt restoredFromVersion")
    .sort({ version: -1 })
    .limit(20)
    .lean();
  return { trip, preferences: (pref?.input as TripInput | undefined) ?? null, latestItinerary, versions };
}

export async function persistPlanVersion(params: {
  userId: string;
  tripId: string;
  plan: TravelPlanV1;
  label: string;
  restoredFromVersion?: number;
}) {
  await connectDb();
  const trip = await Models.Trip.findOne({ _id: params.tripId, userId: params.userId });
  if (!trip) throw new AppError("Trip not found.", 404, "NOT_FOUND");
  const nextVersion = (trip.latestVersion ?? 0) + 1;

  await Models.Itinerary.create({
    tripId: params.tripId,
    userId: params.userId,
    version: nextVersion,
    label: params.label.slice(0, 120),
    plan: params.plan,
    restoredFromVersion: params.restoredFromVersion,
  });

  // Sync normalized hotels & transport collections for filtering/querying
  for (const h of params.plan.hotels) {
    await Models.Hotel.updateOne(
      { tripId: params.tripId, externalId: h.id },
      {
        $set: {
          userId: params.userId,
          name: h.name,
          location: h.location,
          pricePerNight: h.pricePerNight ?? 0,
          totalPrice: h.totalEstimatedPrice ?? 0,
          currency: h.currency,
          starRating: h.starRating ?? undefined,
          starRatingVerified: h.starRatingVerified,
          reviewScore: h.reviewScore ?? undefined,
          reviewCount: h.reviewCount ?? undefined,
          amenities: h.amenities,
          verificationStatus: h.verificationStatus,
          provider: h.provider,
          sourceUrl: h.bookingUrl,
          retrievedAt: new Date(h.retrievedAt),
          raw: h,
        },
      },
      { upsert: true },
    );
  }

  for (const t of params.plan.transportation) {
    await Models.TransportationOffer.updateOne(
      { tripId: params.tripId, externalId: t.id },
      {
        $set: {
          userId: params.userId,
          mode: t.mode,
          carrier: t.carrier,
          origin: t.origin,
          destination: t.destination,
          durationMinutes: t.durationMinutes,
          price: t.price ?? undefined,
          currency: t.currency,
          verificationStatus: t.verificationStatus,
          provider: t.provider,
          sourceUrl: t.bookingUrl,
          retrievedAt: new Date(t.retrievedAt),
          raw: t,
        },
      },
      { upsert: true },
    );
  }

  trip.latestVersion = nextVersion;
  trip.status = params.plan.verification.passed ? "completed" : "incomplete";
  trip.summary = params.plan.tripSummary;
  trip.estimatedTotal = params.plan.budget.estimatedTotal;
  trip.currency = params.plan.budget.currency;
  trip.warnings = params.plan.warnings;
  await trip.save();

  return nextVersion;
}

export async function deleteOwnedTrip(userId: string, tripId: string) {
  assertTripId(tripId);
  await connectDb();
  const res = await Models.Trip.deleteOne({ _id: tripId, userId });
  if (!res.deletedCount) throw new AppError("Trip not found.", 404, "NOT_FOUND");
  await Promise.all([
    Models.TripPreference.deleteMany({ tripId, userId }),
    Models.Itinerary.deleteMany({ tripId, userId }),
    Models.Hotel.deleteMany({ tripId, userId }),
    Models.TransportationOffer.deleteMany({ tripId, userId }),
    Models.AgentRun.deleteMany({ tripId, userId }),
    Models.AgentEvent.deleteMany({ tripId, userId }),
    Models.Conversation.deleteMany({ tripId, userId }),
    Models.BookingIntent.deleteMany({ tripId, userId }),
    Models.Reservation.deleteMany({ tripId, userId }),
    Models.ReplanProposal.deleteMany({ tripId, userId }),
    Models.TripCollaborator.deleteMany({ tripId, ownerId: userId }),
  ]);
}
