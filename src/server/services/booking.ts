import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError } from "@/lib/security/errors";
import { safeExternalUrl } from "@/lib/utils/format";
import { logAudit } from "@/server/repositories/activity";
import type { z } from "zod";
import type { bookingIntentSchema } from "@/lib/validations/travel";

export type BookingIntentInput = z.infer<typeof bookingIntentSchema>;

/**
 * Safe booking-intent workflow:
 * - Never claims a hotel/flight is booked merely because the user selected it.
 * - Never accepts or stores card numbers/CVVs/payment credentials.
 * - Enforces idempotencyKey uniqueness + explicit confirmedByUser approval.
 * - Returns official provider redirect URL for checkout when direct partner API is absent.
 */
export async function createOrConfirmBookingIntent(params: {
  userId: string;
  tripId: string;
  input: BookingIntentInput;
  ip?: string;
}) {
  await connectDb();
  const trip = await Models.Trip.findOne({ _id: params.tripId, userId: params.userId }).lean();
  if (!trip) throw new AppError("Trip not found.", 404, "NOT_FOUND");

  const existing = await Models.BookingIntent.findOne({ idempotencyKey: params.input.idempotencyKey }).lean();
  if (existing) {
    if (existing.userId !== params.userId) {
      throw new AppError("Idempotency key conflict.", 409, "CONFLICT");
    }
    if (params.input.confirmedByUser && !existing.confirmedByUser) {
      const updated = await Models.BookingIntent.findOneAndUpdate(
        { _id: existing._id, userId: params.userId },
        {
          $set: {
            confirmedByUser: true,
            confirmedAt: new Date(),
            status: existing.bookingUrl ? "redirect_issued" : "awaiting_confirmation",
          },
        },
        { returnDocument: "after" },
      ).lean();
      await logAudit({
        userId: params.userId,
        action: "booking_intent.confirmed",
        resource: "bookingIntent",
        resourceId: String(existing._id),
        ip: params.ip,
      });
      return updated;
    }
    return existing;
  }

  const safeUrl = safeExternalUrl(params.input.bookingUrl);
  const created = await Models.BookingIntent.create({
    userId: params.userId,
    tripId: params.tripId,
    idempotencyKey: params.input.idempotencyKey,
    itemType: params.input.itemType,
    itemId: params.input.itemId,
    itemTitle: params.input.itemTitle,
    provider: params.input.provider,
    quotedPrice: params.input.quotedPrice,
    currency: params.input.currency,
    bookingUrl: safeUrl ?? undefined,
    availabilityStatus: safeUrl ? "redirect_ready" : "pending",
    confirmedByUser: params.input.confirmedByUser,
    confirmedAt: params.input.confirmedByUser ? new Date() : undefined,
    status: params.input.confirmedByUser && safeUrl ? "redirect_issued" : "awaiting_confirmation",
  });

  await logAudit({
    userId: params.userId,
    action: "booking_intent.created",
    resource: "bookingIntent",
    resourceId: String(created._id),
    ip: params.ip,
    meta: { provider: params.input.provider, itemType: params.input.itemType },
  });

  return created.toObject();
}
