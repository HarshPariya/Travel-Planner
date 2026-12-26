import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { isValidObjectId } from "@/lib/security/sanitize";
import { requestRunCancellation } from "@/server/services/job-queue";
import { logAudit } from "@/server/repositories/activity";

export async function POST(_req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`trip-cancel:${user.id}`, 10, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests. Please wait.", 429, "RATE_LIMITED");
    const result = await requestRunCancellation(user.id, tripId);
    await logAudit({ userId: user.id, action: "trip.orchestration.cancel_requested", resource: "trip", resourceId: tripId, meta: result });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
