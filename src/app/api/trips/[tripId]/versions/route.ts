import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { isValidObjectId, stripUnsafeKeys } from "@/lib/security/sanitize";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { persistPlanVersion } from "@/server/repositories/trips";
import { logAudit } from "@/server/repositories/activity";
import type { TravelPlanV1 } from "@/ai/schemas/plan";

const restoreSchema = z.object({ version: z.number().int().positive() });

export async function GET(_req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    await connectDb();
    const versions = await Models.Itinerary.find({ tripId, userId: user.id })
      .select("version label createdAt restoredFromVersion")
      .sort({ version: -1 })
      .limit(25)
      .lean();
    return NextResponse.json({ versions });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`version:${user.id}`, 15, 60_000);
    if (!rl.allowed) throw new AppError("Too many restore requests. Try again shortly.", 429, "RATE_LIMITED");
    const { version } = restoreSchema.parse(stripUnsafeKeys(await readJsonBody(req, 2_000)));
    await connectDb();
    const oldDoc = await Models.Itinerary.findOne({ tripId, userId: user.id, version }).lean();
    if (!oldDoc) throw new AppError("Version not found.", 404, "NOT_FOUND");
    const nextVersion = await persistPlanVersion({
      userId: user.id,
      tripId,
      plan: oldDoc.plan as TravelPlanV1,
      label: `Restored from v${version}`,
      restoredFromVersion: version,
    });
    await logAudit({ userId: user.id, action: "trip.version.restored", resource: "trip", resourceId: tripId, meta: { fromVersion: version, toVersion: nextVersion } });
    return NextResponse.json({ version: nextVersion });
  } catch (err) {
    return toErrorResponse(err);
  }
}
