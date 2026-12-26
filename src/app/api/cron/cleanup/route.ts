import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { safeCompare } from "@/lib/security/crypto";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { AppError, toErrorResponse } from "@/lib/security/errors";
import { reclaimStaleRuns } from "@/server/services/job-queue";

export async function POST(req: Request) {
  try {
    const secret = getEnv().CRON_SECRET;
    if (!secret) throw new AppError("CRON_SECRET not configured.", 503, "NOT_CONFIGURED");
    const authHeader = req.headers.get("authorization") ?? "";
    const provided = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!provided || !safeCompare(provided, secret)) {
      throw new AppError("Unauthorized cron invocation.", 401, "UNAUTHORIZED");
    }
    await connectDb();
    const now = new Date();
    const [staleCache, expiredProposals, reclaimedRuns] = await Promise.all([
      Models.ProviderCache.deleteMany({ expiresAt: { $lte: now } }),
      Models.ReplanProposal.deleteMany({ expiresAt: { $lte: now } }),
      reclaimStaleRuns(),
    ]);
    return NextResponse.json({
      ok: true,
      prunedCacheEntries: staleCache.deletedCount,
      prunedProposals: expiredProposals.deletedCount,
      reclaimedRuns,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
