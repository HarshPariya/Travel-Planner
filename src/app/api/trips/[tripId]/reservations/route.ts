import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { cleanText, isValidObjectId, stripUnsafeKeys } from "@/lib/security/sanitize";
import { safeExternalUrl } from "@/lib/utils/format";
import { logAudit } from "@/server/repositories/activity";

const safeField = (max: number) => z.string().trim().max(max).transform((v) => cleanText(v, max));

const createReservationSchema = z.object({
  kind: z.enum(["hotel", "flight", "train", "bus", "activity", "other"]),
  title: safeField(180).refine((v) => v.length >= 2, "Enter a booking title."),
  provider: safeField(100).refine((v) => v.length >= 2, "Enter a provider name."),
  bookingReference: safeField(80).optional(),
  status: z
    .enum(["recommended", "selected", "booking_link", "booking_initiated", "booking_confirmed", "booking_cancelled"])
    .default("booking_confirmed"),
  checkInOrStart: safeField(40).optional(),
  checkOutOrEnd: safeField(40).optional(),
  cancellationDeadline: safeField(40).optional(),
  amountPaid: z.coerce.number().nonnegative().max(10_000_000).default(0),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("INR"),
  bookingUrl: z.string().max(500).optional(),
  notes: safeField(400).optional(),
});

const patchReservationSchema = z.object({
  id: z.string().trim(),
  status: z.enum(["recommended", "selected", "booking_link", "booking_initiated", "booking_confirmed", "booking_cancelled"]).optional(),
  bookingReference: safeField(80).optional(),
  amountPaid: z.coerce.number().nonnegative().max(10_000_000).optional(),
  cancellationDeadline: safeField(40).optional(),
  notes: safeField(400).optional(),
});

export async function GET(_req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    await connectDb();
    const trip = await Models.Trip.findOne({ _id: tripId, userId: user.id }).select("_id").lean();
    if (!trip) throw new AppError("Trip not found.", 404, "NOT_FOUND");
    const reservations = await Models.Reservation.find({ tripId, userId: user.id }).sort({ createdAt: -1 }).lean();
    return NextResponse.json({ reservations });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`res-add:${user.id}`, 20, 60_000);
    if (!rl.allowed) throw new AppError("Too many reservation updates. Wait a moment.", 429, "RATE_LIMITED");
    const parsed = createReservationSchema.parse(stripUnsafeKeys(await readJsonBody(req, 8_000)));
    await connectDb();
    const trip = await Models.Trip.findOne({ _id: tripId, userId: user.id }).select("_id").lean();
    if (!trip) throw new AppError("Trip not found.", 404, "NOT_FOUND");

    const doc = await Models.Reservation.create({
      ...parsed,
      userId: user.id,
      tripId,
      verificationSource: "user_reported",
      bookingUrl: parsed.bookingUrl ? (safeExternalUrl(parsed.bookingUrl) ?? undefined) : undefined,
    });
    await logAudit({ userId: user.id, action: "reservation.created", resource: "reservation", resourceId: String(doc._id), meta: { tripId, kind: parsed.kind, status: parsed.status } });
    return NextResponse.json({ reservation: doc.toObject() }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`res-upd:${user.id}`, 25, 60_000);
    if (!rl.allowed) throw new AppError("Too many updates.", 429, "RATE_LIMITED");
    const parsed = patchReservationSchema.parse(stripUnsafeKeys(await readJsonBody(req, 4_000)));
    if (!isValidObjectId(parsed.id)) throw new AppError("Invalid reservation ID.", 400, "BAD_ID");
    const { id, ...updates } = parsed;
    await connectDb();
    const doc = await Models.Reservation.findOneAndUpdate(
      { _id: id, tripId, userId: user.id },
      { $set: updates },
      { returnDocument: "after" },
    ).lean();
    if (!doc) throw new AppError("Reservation not found.", 404, "NOT_FOUND");
    await logAudit({ userId: user.id, action: "reservation.updated", resource: "reservation", resourceId: id, meta: { tripId, status: updates.status } });
    return NextResponse.json({ reservation: doc });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`res-del:${user.id}`, 20, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests.", 429, "RATE_LIMITED");
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!isValidObjectId(id)) throw new AppError("Invalid reservation ID.", 400, "BAD_ID");
    await connectDb();
    await Models.Reservation.deleteOne({ _id: id, tripId, userId: user.id });
    await logAudit({ userId: user.id, action: "reservation.deleted", resource: "reservation", resourceId: id, meta: { tripId } });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
