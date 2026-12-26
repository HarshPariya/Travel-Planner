import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { isValidObjectId, stripUnsafeKeys } from "@/lib/security/sanitize";
import { chatMessageSchema } from "@/lib/validations/travel";
import { handleAssistantMessage } from "@/server/services/assistant";
import { logAudit } from "@/server/repositories/activity";

export async function POST(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`trip-chat:${user.id}`, 25, 60_000);
    if (!rl.allowed) throw new AppError("Rate limit exceeded.", 429, "RATE_LIMITED");
    const body = chatMessageSchema.parse(stripUnsafeKeys(await readJsonBody(req, 8_000)));
    const result = await handleAssistantMessage({ userId: user.id, tripId, message: body.message });
    await logAudit({ userId: user.id, action: "trip.assistant.message", resource: "trip", resourceId: tripId, meta: { appliedVersion: result.appliedVersion, scopedAgents: result.scopedAgents } });
    return NextResponse.json(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
