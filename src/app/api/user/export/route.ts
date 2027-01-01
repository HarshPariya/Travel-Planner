import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { logAudit } from "@/server/repositories/activity";

export async function GET() {
  try {
    const user = await requireUser();
    const rl = await checkRateLimit(`export:${user.id}`, 4, 60_000);
    if (!rl.allowed) throw new AppError("Too many export requests. Please wait a minute.", 429, "RATE_LIMITED");
    await connectDb();
    const [profile, trips, preferences, itineraries, savedPlaces, conversations, bookingIntents] = await Promise.all([
      Models.User.findById(user.id)
        .select("name email image role onboarded homeCity preferredCurrency preferredTravelStyle dietaryNotes createdAt")
        .lean(),
      Models.Trip.find({ userId: user.id }).lean(),
      Models.TripPreference.find({ userId: user.id }).lean(),
      Models.Itinerary.find({ userId: user.id }).lean(),
      Models.SavedPlace.find({ userId: user.id }).lean(),
      Models.Conversation.find({ userId: user.id }).lean(),
      Models.BookingIntent.find({ userId: user.id }).lean(),
    ]);
    await logAudit({ userId: user.id, action: "user.export", resource: "user", resourceId: user.id });

    return new NextResponse(
      JSON.stringify({ exportedAt: new Date().toISOString(), profile, trips, preferences, itineraries, savedPlaces, conversations, bookingIntents }, null, 2),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": 'attachment; filename="meridian-user-export.json"',
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
