import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { isValidObjectId, stripUnsafeKeys } from "@/lib/security/sanitize";
import { budgetUpdateSchema, type TripInput } from "@/lib/validations/travel";
import { getOwnedTrip, persistPlanVersion } from "@/server/repositories/trips";
import { logAudit } from "@/server/repositories/activity";
import { runBudgetAgent } from "@/ai/agents/workers";
import { Models } from "@/lib/db/models";
import { connectDb } from "@/lib/db/mongoose";
import type { TravelPlanV1 } from "@/ai/schemas/plan";

export async function PATCH(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`budget:${user.id}`, 12, 60_000);
    if (!rl.allowed) throw new AppError("Too many updates. Please wait a moment.", 429, "RATE_LIMITED");
    const body = budgetUpdateSchema.parse(stripUnsafeKeys(await readJsonBody(req, 4_000)));
    const owned = await getOwnedTrip(user.id, tripId);
    const currentPlan = owned.latestItinerary?.plan as TravelPlanV1 | undefined;
    const currentInput = owned.preferences as TripInput | null;
    if (!currentPlan || !currentInput) throw new AppError("Generate a trip plan before adjusting budget.", 400, "NO_PLAN");

    const mode = body.budgetMode ?? currentInput.budgetMode;
    const tier = body.budgetTier ?? currentInput.budgetTier;
    const travelers = currentPlan.preferences.travelersTotal;
    const days = currentPlan.preferences.totalDays;
    const normalizedTotal =
      mode === "per-person" ? body.budgetAmount * travelers : mode === "daily" ? body.budgetAmount * days : body.budgetAmount;

    const nextReq = {
      ...currentPlan.preferences,
      currency: body.currency,
      budgetTier: tier,
      budgetMode: mode,
      normalizedBudgetTotal: normalizedTotal,
    };
    const { budget } = await runBudgetAgent(nextReq, currentPlan.hotels, currentPlan.transportation);
    const nextPlan: TravelPlanV1 = { ...currentPlan, preferences: nextReq, budget };

    await connectDb();
    await Models.TripPreference.updateOne(
      { tripId, userId: user.id },
      { $set: { input: { ...currentInput, budgetAmount: body.budgetAmount, budgetMode: mode, budgetTier: tier, currency: body.currency } } },
    );
    const version = await persistPlanVersion({
      userId: user.id,
      tripId,
      plan: nextPlan,
      label: `Budget updated to ${body.currency} ${body.budgetAmount}`,
    });

    await logAudit({ userId: user.id, action: "trip.budget.updated", resource: "trip", resourceId: tripId, meta: { version, currency: body.currency, budgetAmount: body.budgetAmount, tier } });
    return NextResponse.json({ version, budget });
  } catch (err) {
    return toErrorResponse(err);
  }
}
