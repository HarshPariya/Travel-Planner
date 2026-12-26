import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import type { AgentProgressPayload } from "@/ai/graph/orchestrator";

export async function createAgentRun(params: {
  tripId: string;
  userId: string;
  threadId: string;
  mode: "full" | "budget-refresh" | "resume";
}) {
  await connectDb();
  const run = await Models.AgentRun.create({
    tripId: params.tripId,
    userId: params.userId,
    threadId: params.threadId,
    mode: params.mode,
    status: "running",
    startedAt: new Date(),
  });
  await Models.Trip.updateOne(
    { _id: params.tripId, userId: params.userId },
    { $set: { status: "planning", currentRunId: String(run._id) } },
  );
  return String(run._id);
}

export async function recordAgentEvent(params: {
  runId: string;
  tripId: string;
  userId: string;
  seq: number;
  event: AgentProgressPayload;
}) {
  await connectDb();
  await Models.AgentEvent.create({
    runId: params.runId,
    tripId: params.tripId,
    userId: params.userId,
    seq: params.seq,
    agent: params.event.agent,
    status: params.event.status,
    task: params.event.task,
    summary: params.event.summary,
    error: params.event.error,
    startedAt: params.event.startedAt,
    completedAt: params.event.completedAt,
  });
}

export async function finishAgentRun(params: {
  runId: string;
  status: "completed" | "partial" | "failed";
  errorMessage?: string;
}) {
  await connectDb();
  await Models.AgentRun.updateOne(
    { _id: params.runId },
    {
      $set: {
        status: params.status,
        completedAt: new Date(),
        ...(params.errorMessage ? { errorMessage: params.errorMessage.slice(0, 500) } : {}),
      },
    },
  );
}

export async function logAudit(params: {
  userId?: string;
  action: string;
  resource?: string;
  resourceId?: string;
  severity?: "info" | "warn" | "security";
  ip?: string;
  meta?: Record<string, unknown>;
}) {
  try {
    await connectDb();
    await Models.AuditLog.create({
      userId: params.userId,
      action: params.action,
      resource: params.resource,
      resourceId: params.resourceId,
      severity: params.severity ?? "info",
      ip: params.ip,
      meta: params.meta,
    });
  } catch {
    // Audit write must never crash primary response path
  }
}

export async function pushNotification(params: {
  userId: string;
  title: string;
  body: string;
  kind?: "info" | "success" | "warning";
  href?: string;
}) {
  try {
    await connectDb();
    await Models.Notification.create({
      userId: params.userId,
      title: params.title.slice(0, 120),
      body: params.body.slice(0, 400),
      kind: params.kind ?? "info",
      href: params.href,
    });
  } catch {
    // Non-blocking notification
  }
}

export async function getRecentEventsForTrip(userId: string, tripId: string, limit = 30, runId?: string) {
  await connectDb();
  const filter: Record<string, unknown> = { userId, tripId };
  if (runId) filter.runId = runId;
  return Models.AgentEvent.find(filter).sort({ createdAt: -1, seq: -1 }).limit(limit).lean();
}

export async function getRecentActivityForUser(userId: string, limit = 8) {
  await connectDb();
  return Models.AgentEvent.find({ userId, status: { $in: ["completed", "failed"] } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
}
