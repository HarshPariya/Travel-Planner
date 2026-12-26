import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit, clientIp } from "@/lib/security/rate-limit";
import { stripUnsafeKeys } from "@/lib/security/sanitize";
import { tripInputSchema } from "@/lib/validations/travel";
import { createTripRecord, listUserTrips } from "@/server/repositories/trips";
import { startTripPlanningRun } from "@/server/services/planner";
import { logAudit } from "@/server/repositories/activity";

export async function GET() {
  try {
    const user = await requireUser();
    const trips = await listUserTrips(user.id);
    return NextResponse.json({ trips });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const rl = await checkRateLimit(`trip-create:${user.id}:${clientIp(req)}`, 10, 60_000);
    if (!rl.allowed) throw new AppError("Rate limit exceeded. Please wait a minute.", 429, "RATE_LIMITED");

    const raw = stripUnsafeKeys(await readJsonBody(req, 32_000));
    const input = tripInputSchema.parse(raw);
    const { tripId, trip } = await createTripRecord(user.id, input);

    const run = await startTripPlanningRun({ userId: user.id, tripId, input, mode: "full" });
    await logAudit({ userId: user.id, action: "trip.created", resource: "trip", resourceId: tripId, ip: clientIp(req) });

    return NextResponse.json({ tripId, trip, run }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
