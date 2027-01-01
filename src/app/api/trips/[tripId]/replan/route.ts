import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { isValidObjectId, stripUnsafeKeys } from "@/lib/security/sanitize";
import { getOwnedTrip, persistPlanVersion } from "@/server/repositories/trips";
import { logAudit } from "@/server/repositories/activity";
import { buildReplanProposal } from "@/lib/travel/replanner";
import type { TravelPlanV1 } from "@/ai/schemas/plan";

const createSchema = z.object({
  trigger: z.enum(["flight_delayed", "rain_disruption", "skip_activity", "slower_pace", "extend_trip"]),
  delayHours: z.coerce.number().int().min(1).max(8).optional(),
  targetDay: z.coerce.number().int().min(1).max(30).optional(),
  skipTitle: z.string().trim().min(2).max(120).optional(),
});

const decideSchema = z.object({
  proposalId: z.string().trim(),
  decision: z.enum(["approve", "reject"]),
});

export async function GET(_req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`replan-get:${user.id}`, 30, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests.", 429, "RATE_LIMITED");
    await connectDb();
    const proposals = await Models.ReplanProposal.find({ tripId, userId: user.id, status: "pending" })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();
    return NextResponse.json({ proposals });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`replan:${user.id}`, 12, 60_000);
    if (!rl.allowed) throw new AppError("Too many re-plan requests. Wait a moment.", 429, "RATE_LIMITED");
    const body = createSchema.parse(stripUnsafeKeys(await readJsonBody(req, 4_000)));
    const owned = await getOwnedTrip(user.id, tripId);
    const currentPlan = owned.latestItinerary?.plan as TravelPlanV1 | undefined;
    if (!currentPlan) throw new AppError("Build an itinerary before re-planning.", 400, "NO_PLAN");

    await connectDb();
    const reservations = await Models.Reservation.find({ tripId, userId: user.id }).lean();
    const draft = buildReplanProposal({
      plan: currentPlan,
      trigger: body.trigger,
      delayHours: body.delayHours,
      targetDay: body.targetDay,
      skipTitle: body.skipTitle,
      reservations: reservations.map((r) => ({
        title: r.title,
        kind: r.kind,
        status: r.status,
        checkInOrStart: r.checkInOrStart ?? undefined,
      })),
    });

    const doc = await Models.ReplanProposal.create({
      userId: user.id,
      tripId,
      baseVersion: owned.trip.latestVersion ?? 1,
      ...draft,
      status: "pending",
      expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
    });
    await logAudit({ userId: user.id, action: "trip.replan.proposed", resource: "trip", resourceId: tripId, meta: { trigger: body.trigger, affectedDays: draft.affectedDays } });
    return NextResponse.json({ proposal: doc.toObject() }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`replan-dec:${user.id}`, 15, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests.", 429, "RATE_LIMITED");
    const body = decideSchema.parse(stripUnsafeKeys(await readJsonBody(req, 2_000)));
    if (!isValidObjectId(body.proposalId)) throw new AppError("Invalid proposal ID.", 400, "BAD_ID");

    await connectDb();
    const nextStatus = body.decision === "reject" ? "rejected" : "approved";
    const proposal = await Models.ReplanProposal.findOneAndUpdate(
      { _id: body.proposalId, tripId, userId: user.id, status: "pending" },
      { $set: { status: nextStatus } },
      { returnDocument: "after" },
    );
    if (!proposal) {
      const exists = await Models.ReplanProposal.exists({ _id: body.proposalId, tripId, userId: user.id });
      throw exists
        ? new AppError("Proposal already processed.", 409, "CONFLICT")
        : new AppError("Proposal not found or expired.", 404, "NOT_FOUND");
    }

    if (body.decision === "reject") {
      await logAudit({ userId: user.id, action: "trip.replan.rejected", resource: "trip", resourceId: tripId, meta: { proposalId: body.proposalId } });
      return NextResponse.json({ status: "rejected" });
    }

    let version: number;
    try {
      version = await persistPlanVersion({
        userId: user.id,
        tripId,
        plan: proposal.proposedPlan as TravelPlanV1,
        label: `Approved adjustment: ${proposal.trigger.replaceAll("_", " ")}`,
      });
    } catch (err) {
      await Models.ReplanProposal.updateOne({ _id: body.proposalId, userId: user.id }, { $set: { status: "pending" } });
      throw err;
    }
    await logAudit({ userId: user.id, action: "trip.replan.approved", resource: "trip", resourceId: tripId, meta: { proposalId: body.proposalId, version } });
    return NextResponse.json({ status: "approved", version });
  } catch (err) {
    return toErrorResponse(err);
  }
}
