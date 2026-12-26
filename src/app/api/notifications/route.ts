import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { logAudit } from "@/server/repositories/activity";

export async function GET() {
  try {
    const user = await requireUser();
    const rl = await checkRateLimit(`notif-read:${user.id}`, 20, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests. Wait a moment.", 429, "RATE_LIMITED");
    await connectDb();
    const notifications = await Models.Notification.find({ userId: user.id }).sort({ createdAt: -1 }).limit(40).lean();
    return NextResponse.json({ notifications });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH() {
  try {
    const user = await requireUser();
    const rl = await checkRateLimit(`notif-read:${user.id}`, 20, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests. Wait a moment.", 429, "RATE_LIMITED");
    await connectDb();
    await Models.Notification.updateMany({ userId: user.id, read: false }, { $set: { read: true } });
    await logAudit({ userId: user.id, action: "notifications.read", resource: "notification" });
    return NextResponse.json({ markedRead: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
