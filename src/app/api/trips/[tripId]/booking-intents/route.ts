import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit, clientIp } from "@/lib/security/rate-limit";
import { isValidObjectId, stripUnsafeKeys } from "@/lib/security/sanitize";
import { bookingIntentSchema } from "@/lib/validations/travel";
import { createOrConfirmBookingIntent } from "@/server/services/booking";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";

export async function GET(_req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    await connectDb();
    const intents = await Models.BookingIntent.find({ userId: user.id, tripId }).sort({ createdAt: -1 }).lean();
    return NextResponse.json({ intents });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`booking:${user.id}`, 15, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests. Please wait a moment.", 429, "RATE_LIMITED");
    const input = bookingIntentSchema.parse(stripUnsafeKeys(await readJsonBody(req, 8_000)));
    const intent = await createOrConfirmBookingIntent({
      userId: user.id,
      tripId,
      input,
      ip: clientIp(req),
    });
    return NextResponse.json({ intent }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
