import { randomUUID } from "node:crypto";
import { runTravelOrchestrator, type AgentProgressPayload } from "@/ai/graph/orchestrator";
import { finishAgentRun, logAudit, pushNotification, recordAgentEvent } from "@/server/repositories/activity";
import { getOwnedTrip, persistPlanVersion } from "@/server/repositories/trips";
import { checkUserRunQuota, recordUsage } from "@/server/services/usage";
import { heartbeatRunLease, isRunCancelRequested } from "@/server/services/job-queue";
import { Models } from "@/lib/db/models";
import { connectDb } from "@/lib/db/mongoose";
import { AppError } from "@/lib/security/errors";
import { getEnv } from "@/lib/env";
import type { TripInput } from "@/lib/validations/travel";

const LEASE_MS = 90_000;

export async function isTripRunActive(tripId: string): Promise<boolean> {
  await connectDb();
  const count = await Models.AgentRun.countDocuments({
    tripId,
    status: { $in: ["queued", "running"] },
    leaseExpiresAt: { $gt: new Date() },
    cancelRequested: { $ne: true },
  });
  return count > 0;
}

/** Executes a claimed MongoDB job run with durable heartbeats, cancellation checks, and usage tracking. */
export async function executeClaimedRun(params: {
  runId: string;
  userId: string;
  tripId: string;
  threadId: string;
  mode: "full" | "budget-refresh" | "resume";
  correlationId: string;
  leaseOwner: string;
  inputOverride?: TripInput;
}) {
  const startedMs = Date.now();
  const owned = await getOwnedTrip(params.userId, params.tripId);
  const input = params.inputOverride ?? owned.preferences;
  if (!input) throw new Error("Trip preferences missing for orchestration.");

  const lastEv = await Models.AgentEvent.findOne({ runId: params.runId }).sort({ seq: -1 }).select("seq").lean();
  let seq = lastEv?.seq ?? 0;
  const completedNodes = new Set<string>();

  try {
    const plan = await runTravelOrchestrator({
      input,
      threadId: params.threadId,
      resumeFromCheckpoint: params.mode === "resume",
      shouldCancel: () => isRunCancelRequested(params.runId),
      onProgress: async (event: AgentProgressPayload) => {
        seq += 1;
        await recordAgentEvent({ runId: params.runId, tripId: params.tripId, userId: params.userId, seq, event });
        if (event.status === "completed") completedNodes.add(event.agent);
        await Models.AgentRun.updateOne(
          { _id: params.runId },
          {
            $set: {
              lastCursor: seq,
              completedNodes: Array.from(completedNodes),
              heartbeatAt: new Date(),
              leaseExpiresAt: new Date(Date.now() + LEASE_MS),
            },
          },
        );
        await heartbeatRunLease(params.runId, params.leaseOwner);
      },
    });

    if (await isRunCancelRequested(params.runId)) {
      await logAudit({ userId: params.userId, action: "trip.orchestration.cancelled", resource: "trip", resourceId: params.tripId, meta: { runId: params.runId, correlationId: params.correlationId } });
      return;
    }

    const version = await persistPlanVersion({
      userId: params.userId,
      tripId: params.tripId,
      plan,
      label: params.mode === "budget-refresh" ? "Budget updated" : "Orchestrated travel plan",
    });

    const finalRunStatus = plan.verification.passed ? "completed" : "partial";
    await finishAgentRun({ runId: params.runId, status: finalRunStatus });
    await recordUsage({
      userId: params.userId,
      tripId: params.tripId,
      runId: params.runId,
      correlationId: params.correlationId,
      provider: "meridian_orchestrator",
      durationMs: Date.now() - startedMs,
      toolCalls: completedNodes.size,
      ok: true,
    });
    await pushNotification({
      userId: params.userId,
      title: plan.verification.passed ? "Your trip plan is ready" : "Trip plan saved — details incomplete",
      body: plan.verification.passed
        ? `Saved version ${version} with ${plan.dailyItinerary.length} day(s), ${plan.attractions.length} attraction(s), and ${plan.hotels.length} stay(s).`
        : `Version ${version} is saved as incomplete (${plan.verification.missingSections.join(", ") || "missing details"}). Open the trip to finish & refresh it.`,
      kind: plan.verification.passed ? "success" : "warning",
      href: `/trips/${params.tripId}/plan`,
    });
    await logAudit({ userId: params.userId, action: "trip.orchestration.completed", resource: "trip", resourceId: params.tripId, meta: { version, runId: params.runId, correlationId: params.correlationId } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Orchestration failed.";
    if (/cancelled/i.test(msg)) {
      await connectDb();
      await Models.AgentRun.updateOne({ _id: params.runId }, { $set: { status: "cancelled", completedAt: new Date() } });
      await Models.Trip.updateOne({ _id: params.tripId, userId: params.userId }, { $set: { status: "cancelled" } });
      return;
    }
    await connectDb();
    await Models.Trip.updateOne({ _id: params.tripId, userId: params.userId }, { $set: { status: "failed", warnings: [msg] } });
    await finishAgentRun({ runId: params.runId, status: "failed", errorMessage: msg });
    await recordUsage({
      userId: params.userId,
      tripId: params.tripId,
      runId: params.runId,
      correlationId: params.correlationId,
      provider: "meridian_orchestrator",
      durationMs: Date.now() - startedMs,
      ok: false,
    });
    await logAudit({ userId: params.userId, action: "trip.orchestration.failed", resource: "trip", resourceId: params.tripId, severity: "warn", meta: { msg, correlationId: params.correlationId } });
  }
}

/**
 * Enqueues a durable MongoDB-backed trip planning job (preventing duplicate active runs & enforcing daily quotas).
 * When running in local/single-node mode (`QUEUE_PROVIDER=mongodb`), kicks execution immediately while persisting
 * full lease/checkpoint/cursor state so standalone workers or restarts can reclaim safely.
 */
export async function startTripPlanningRun(params: {
  userId: string;
  tripId: string;
  input?: TripInput;
  mode?: "full" | "budget-refresh" | "resume";
}) {
  await connectDb();
  const owned = await getOwnedTrip(params.userId, params.tripId);
  const input = params.input ?? owned.preferences;
  if (!input) throw new Error("Trip preferences missing for orchestration.");

  // Atomic duplicate-run check against persistent DB leases (survives server restarts!)
  if (await isTripRunActive(params.tripId)) {
    const active = await Models.AgentRun.findOne({ tripId: params.tripId, userId: params.userId, status: { $in: ["queued", "running"] } })
      .sort({ createdAt: -1 })
      .lean();
    return { alreadyRunning: true, runId: active ? String(active._id) : undefined, threadId: active?.threadId };
  }

  const quota = await checkUserRunQuota(params.userId);
  if (!quota.allowed) {
    throw new AppError(quota.reason ?? "Daily planning quota reached.", 429, "QUOTA_EXCEEDED");
  }

  const previousRun = await Models.AgentRun.findOne({ tripId: params.tripId, userId: params.userId }).sort({ createdAt: -1 }).lean();
  const threadId =
    params.mode === "resume" && previousRun?.threadId ? previousRun.threadId : `trip-${params.tripId}-${randomUUID().slice(0, 8)}`;
  const correlationId = randomUUID();
  const now = new Date();
  const leaseOwner = `inproc-${correlationId.slice(0, 8)}`;

  const run = await Models.AgentRun.create({
    tripId: params.tripId,
    userId: params.userId,
    threadId,
    correlationId,
    mode: params.mode ?? "full",
    status: getEnv().QUEUE_PROVIDER === "external" ? "queued" : "running",
    attemptCount: getEnv().QUEUE_PROVIDER === "external" ? 0 : 1,
    maxAttempts: 2,
    leaseOwner: getEnv().QUEUE_PROVIDER === "external" ? undefined : leaseOwner,
    heartbeatAt: now,
    leaseExpiresAt: new Date(now.getTime() + LEASE_MS),
    startedAt: now,
  });

  const runId = String(run._id);
  await Models.Trip.updateOne(
    { _id: params.tripId, userId: params.userId },
    { $set: { status: getEnv().QUEUE_PROVIDER === "external" ? "queued" : "planning", currentRunId: runId } },
  );

  if (getEnv().QUEUE_PROVIDER !== "external") {
    void executeClaimedRun({
      runId,
      userId: params.userId,
      tripId: params.tripId,
      threadId,
      mode: params.mode ?? "full",
      correlationId,
      leaseOwner,
      inputOverride: input,
    });
  }

  return { alreadyRunning: false, runId, threadId, correlationId };
}
