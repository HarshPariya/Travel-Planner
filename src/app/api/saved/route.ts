import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError, readJsonBody, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { isValidObjectId, stripUnsafeKeys } from "@/lib/security/sanitize";
import { savedPlaceSchema } from "@/lib/validations/travel";
import { logAudit } from "@/server/repositories/activity";

export async function GET() {
  try {
    const user = await requireUser();
    await connectDb();
    const items = await Models.SavedPlace.find({ userId: user.id }).sort({ createdAt: -1 }).limit(100).lean();
    return NextResponse.json({ items });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const rl = await checkRateLimit(`saved:${user.id}`, 30, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests. Please wait a moment.", 429, "RATE_LIMITED");
    const data = savedPlaceSchema.parse(stripUnsafeKeys(await readJsonBody(req, 16_000)));
    await connectDb();
    const doc = await Models.SavedPlace.findOneAndUpdate(
      { userId: user.id, kind: data.kind, title: data.title },
      { $set: { ...data, userId: user.id } },
      { upsert: true, returnDocument: "after" },
    ).lean();
    await logAudit({ userId: user.id, action: "saved.added", resource: "savedPlace", resourceId: String(doc?._id ?? ""), meta: { kind: data.kind, title: data.title } });
    return NextResponse.json({ item: doc }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireUser();
    const rl = await checkRateLimit(`saved-del:${user.id}`, 30, 60_000);
    if (!rl.allowed) throw new AppError("Too many requests. Please wait a moment.", 429, "RATE_LIMITED");
    const id = new URL(req.url).searchParams.get("id") ?? "";
    if (!isValidObjectId(id)) throw new AppError("Invalid saved item ID.", 400, "BAD_ID");
    await connectDb();
    await Models.SavedPlace.deleteOne({ _id: id, userId: user.id });
    await logAudit({ userId: user.id, action: "saved.removed", resource: "savedPlace", resourceId: id });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
