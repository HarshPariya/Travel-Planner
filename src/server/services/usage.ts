import { getEnv } from "@/lib/env";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";

export type PlanTier = "free" | "pro" | "premium";

export interface QuotaLimits {
  dailyRuns: number;
  concurrentRuns: number;
  maxTokensPerRun: number;
  maxToolCallsPerRun: number;
}

/** Configurable tier quotas (no payment processing attached yet). */
export function getTierQuotas(tier: PlanTier = "free"): QuotaLimits {
  const dailyEnv = getEnv().AGENT_DAILY_RUN_LIMIT;
  if (tier === "premium") {
    return { dailyRuns: Math.max(dailyEnv * 5, 50), concurrentRuns: 4, maxTokensPerRun: 60_000, maxToolCallsPerRun: 60 };
  }
  if (tier === "pro") {
    return { dailyRuns: Math.max(dailyEnv * 2, 25), concurrentRuns: 2, maxTokensPerRun: 40_000, maxToolCallsPerRun: 40 };
  }
  return { dailyRuns: dailyEnv, concurrentRuns: 1, maxTokensPerRun: 25_000, maxToolCallsPerRun: 25 };
}

export async function checkUserRunQuota(userId: string, tier: PlanTier = "free"): Promise<{
  allowed: boolean;
  reason?: string;
  usedToday: number;
  limit: number;
}> {
  await connectDb();
  const limits = getTierQuotas(tier);
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [usedToday, activeCount] = await Promise.all([
    Models.AgentRun.countDocuments({ userId, createdAt: { $gte: startOfDay } }),
    Models.AgentRun.countDocuments({ userId, status: { $in: ["queued", "running"] }, leaseExpiresAt: { $gt: new Date() } }),
  ]);

  if (usedToday >= limits.dailyRuns) {
    return {
      allowed: false,
      reason: `Daily planning limit reached (${usedToday}/${limits.dailyRuns}). Try again tomorrow.`,
      usedToday,
      limit: limits.dailyRuns,
    };
  }
  if (activeCount >= limits.concurrentRuns) {
    return {
      allowed: false,
      reason: "Another planning run is currently in progress. Wait for it to finish or cancel it first.",
      usedToday,
      limit: limits.dailyRuns,
    };
  }
  return { allowed: true, usedToday, limit: limits.dailyRuns };
}

export async function recordUsage(params: {
  userId: string;
  tripId?: string;
  runId?: string;
  correlationId?: string;
  provider: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  toolCalls?: number;
  searchRequests?: number;
  mapsRequests?: number;
  retryCount?: number;
  durationMs?: number;
  estimatedCostUsd?: number;
  ok?: boolean;
}) {
  try {
    await connectDb();
    await Models.UsageRecord.create({
      userId: params.userId,
      tripId: params.tripId,
      runId: params.runId,
      correlationId: params.correlationId,
      provider: params.provider,
      model: params.model,
      inputTokens: params.inputTokens ?? 0,
      outputTokens: params.outputTokens ?? 0,
      toolCalls: params.toolCalls ?? 0,
      searchRequests: params.searchRequests ?? 0,
      mapsRequests: params.mapsRequests ?? 0,
      retryCount: params.retryCount ?? 0,
      durationMs: params.durationMs ?? 0,
      estimatedCostUsd: params.estimatedCostUsd ?? 0,
      ok: params.ok ?? true,
    });
  } catch {
    // Non-blocking accounting write
  }
}
