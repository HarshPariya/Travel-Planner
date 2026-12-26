import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { stripUnsafeKeys } from "@/lib/security/sanitize";
import { profileUpdateSchema } from "@/lib/validations/travel";
import { logAudit } from "@/server/repositories/activity";

export async function GET() {
  try {
    const user = await requireUser();
    await connectDb();
    const doc = await Models.User.findById(user.id)
      .select("name email image role onboarded homeCity preferredCurrency preferredTravelStyle dietaryNotes")
      .lean();
    return NextResponse.json({ profile: doc });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const rl = await checkRateLimit(`profile:${user.id}`, 20, 60_000);
    if (!rl.allowed) throw new AppError("Too many profile updates. Wait a moment.", 429, "RATE_LIMITED");
    const body = profileUpdateSchema.parse(stripUnsafeKeys(await readJsonBody(req, 16_000)));
    await connectDb();
    const updated = await Models.User.findByIdAndUpdate(user.id, { $set: body }, { returnDocument: "after" })
      .select("name email image role onboarded homeCity preferredCurrency preferredTravelStyle dietaryNotes")
      .lean();
    await logAudit({ userId: user.id, action: "user.profile.updated", resource: "user", resourceId: user.id });
    return NextResponse.json({ profile: updated });
  } catch (err) {
    return toErrorResponse(err);
  }
}
