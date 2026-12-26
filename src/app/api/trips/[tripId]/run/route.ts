import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { isValidObjectId, stripUnsafeKeys } from "@/lib/security/sanitize";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { startTripPlanningRun } from "@/server/services/planner";
import { logAudit } from "@/server/repositories/activity";
import { z } from "zod";

const bodySchema = z.object({ mode: z.enum(["full", "budget-refresh", "resume"]).default("full") });

export async function POST(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`trip-run:${user.id}`, 8, 60_000);
    if (!rl.allowed) throw new AppError("Too many planning runs. Try again shortly.", 429, "RATE_LIMITED");
    const parsed = bodySchema.parse(stripUnsafeKeys(await readJsonBody(req, 2_000).catch(() => ({}))));
    const result = await startTripPlanningRun({ userId: user.id, tripId, mode: parsed.mode });
    await logAudit({ userId: user.id, action: "trip.orchestration.started", resource: "trip", resourceId: tripId, meta: { mode: parsed.mode } });
    return NextResponse.json(result, { status: 202 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
