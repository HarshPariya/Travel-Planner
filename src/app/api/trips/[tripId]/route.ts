import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { deleteOwnedTrip, getOwnedTrip } from "@/server/repositories/trips";
import { Models } from "@/lib/db/models";
import { connectDb } from "@/lib/db/mongoose";
import { getRecentEventsForTrip, logAudit } from "@/server/repositories/activity";

export async function GET(_req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    const rl = await checkRateLimit(`trip-get:${user.id}`, 60, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests. Please wait a moment.", 429, "RATE_LIMITED");
    const owned = await getOwnedTrip(user.id, tripId);
    await connectDb();
    const [events, messages, bookingIntents] = await Promise.all([
      getRecentEventsForTrip(user.id, tripId, 40),
      Models.Conversation.find({ tripId, userId: user.id }).sort({ createdAt: 1 }).limit(80).lean(),
      Models.BookingIntent.find({ tripId, userId: user.id }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);
    return NextResponse.json({
      trip: owned.trip,
      preferences: owned.preferences,
      itinerary: owned.latestItinerary,
      versions: owned.versions,
      events: events.reverse(),
      messages,
      bookingIntents,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    const rl = await checkRateLimit(`trip-del:${user.id}`, 15, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests. Please wait a moment.", 429, "RATE_LIMITED");
    await deleteOwnedTrip(user.id, tripId);
    await logAudit({ userId: user.id, action: "trip.deleted", resource: "trip", resourceId: tripId });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
