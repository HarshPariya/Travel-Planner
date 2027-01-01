import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { isValidObjectId, stripUnsafeKeys } from "@/lib/security/sanitize";
import { logAudit } from "@/server/repositories/activity";

const inviteSchema = z.object({
  email: z.string().trim().email().max(180).transform((v) => v.toLowerCase()),
  role: z.enum(["editor", "viewer"]).default("viewer"),
});

/** Owner-only collaboration foundation (RBAC, explicit sharing consent, no default public links). */
export async function GET(_req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`collab-get:${user.id}`, 30, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests.", 429, "RATE_LIMITED");
    await connectDb();
    const trip = await Models.Trip.findOne({ _id: tripId, userId: user.id }).select("_id").lean();
    if (!trip) throw new AppError("Trip not found.", 404, "NOT_FOUND");
    const collaborators = await Models.TripCollaborator.find({ tripId, ownerId: user.id, status: { $ne: "revoked" } }).lean();
    return NextResponse.json({ collaborators });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`collab:${user.id}`, 10, 60_000);
    if (!rl.allowed) throw new AppError("Too many invites. Wait a moment.", 429, "RATE_LIMITED");
    const body = inviteSchema.parse(stripUnsafeKeys(await readJsonBody(req, 2_000)));
    await connectDb();
    const trip = await Models.Trip.findOne({ _id: tripId, userId: user.id }).select("_id").lean();
    if (!trip) throw new AppError("Only the trip owner can invite collaborators.", 403, "FORBIDDEN");

    const doc = await Models.TripCollaborator.findOneAndUpdate(
      { tripId, email: body.email },
      { $set: { ownerId: user.id, role: body.role, status: "invited", invitedBy: user.id } },
      { upsert: true, returnDocument: "after" },
    ).lean();
    await logAudit({ userId: user.id, action: "trip.collaborator.invited", resource: "trip", resourceId: tripId, meta: { role: body.role } });
    return NextResponse.json({ collaborator: doc }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`collab-del:${user.id}`, 15, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests.", 429, "RATE_LIMITED");
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!isValidObjectId(id)) throw new AppError("Invalid collaborator ID.", 400, "BAD_ID");
    await connectDb();
    await Models.TripCollaborator.updateOne({ _id: id, tripId, ownerId: user.id }, { $set: { status: "revoked" } });
    await logAudit({ userId: user.id, action: "trip.collaborator.revoked", resource: "trip", resourceId: tripId });
    return NextResponse.json({ revoked: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
