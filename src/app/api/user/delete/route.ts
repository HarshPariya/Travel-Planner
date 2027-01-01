import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { stripUnsafeKeys } from "@/lib/security/sanitize";
import { logAudit } from "@/server/repositories/activity";

export async function DELETE(req: Request) {
  try {
    const user = await requireUser();
    const rl = await checkRateLimit(`user-delete:${user.id}`, 5, 60_000);
    if (!rl.allowed) throw new AppError("Too many attempts. Please wait a minute.", 429, "RATE_LIMITED");
    const body = stripUnsafeKeys(await readJsonBody<{ confirm?: string }>(req, 4_000));
    if (body?.confirm !== "DELETE") {
      throw new AppError('Confirmation string "DELETE" is required.', 400, "CONFIRM_REQUIRED");
    }
    await connectDb();
    await Promise.all([
      Models.Trip.deleteMany({ userId: user.id }),
      Models.TripPreference.deleteMany({ userId: user.id }),
      Models.Itinerary.deleteMany({ userId: user.id }),
      Models.Hotel.deleteMany({ userId: user.id }),
      Models.TransportationOffer.deleteMany({ userId: user.id }),
      Models.SavedPlace.deleteMany({ userId: user.id }),
      Models.AgentRun.deleteMany({ userId: user.id }),
      Models.AgentEvent.deleteMany({ userId: user.id }),
      Models.Conversation.deleteMany({ userId: user.id }),
      Models.BookingIntent.deleteMany({ userId: user.id }),
      Models.Reservation.deleteMany({ userId: user.id }),
      Models.ReplanProposal.deleteMany({ userId: user.id }),
      Models.TripCollaborator.deleteMany({ ownerId: user.id }),
      Models.UsageRecord.deleteMany({ userId: user.id }),
      Models.Notification.deleteMany({ userId: user.id }),
      Models.Session.deleteMany({ userId: user.id }),
      Models.Account.deleteMany({ userId: user.id }),
      Models.User.deleteOne({ _id: user.id }),
    ]);
    await logAudit({ userId: user.id, action: "user.deleted", resource: "user", resourceId: user.id, severity: "security" });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
