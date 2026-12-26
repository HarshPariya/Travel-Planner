import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";

const LEASE_MS = 90_000;

export async function heartbeatRunLease(runId: string, leaseOwner: string) {
  await connectDb();
  const now = new Date();
  await Models.AgentRun.updateOne(
    { _id: runId, leaseOwner, status: "running" },
    { $set: { heartbeatAt: now, leaseExpiresAt: new Date(now.getTime() + LEASE_MS) } },
  );
}

export async function isRunCancelRequested(runId: string): Promise<boolean> {
  await connectDb();
  const doc = await Models.AgentRun.findById(runId).select("cancelRequested status").lean();
  return Boolean(!doc || doc.cancelRequested || doc.status === "cancelled");
}

export async function requestRunCancellation(userId: string, tripId: string, runId?: string) {
  await connectDb();
  const filter: Record<string, unknown> = { tripId, userId, status: { $in: ["queued", "running"] } };
  if (runId) filter._id = runId;

  const updated = await Models.AgentRun.updateMany(filter, {
    $set: { cancelRequested: true, status: "cancelled", completedAt: new Date() },
  });
  await Models.Trip.updateOne({ _id: tripId, userId }, { $set: { status: "cancelled" } });
  return { cancelledRuns: updated.modifiedCount };
}

/** Atomically claims the oldest queued job or expired-lease run for a standalone worker process. */
export async function claimNextRunnableJob(workerId: string) {
  await connectDb();
  const now = new Date();
  return Models.AgentRun.findOneAndUpdate(
    {
      cancelRequested: { $ne: true },
      $or: [
        { status: "queued" },
        { status: "running", leaseExpiresAt: { $lte: now }, attemptCount: { $lt: 2 } },
      ],
    },
    {
      $set: {
        status: "running",
        leaseOwner: workerId,
        heartbeatAt: now,
        leaseExpiresAt: new Date(now.getTime() + LEASE_MS),
        startedAt: now,
      },
      $inc: { attemptCount: 1 },
    },
    { sort: { createdAt: 1 }, returnDocument: "after" },
  ).lean();
}

/** Marks stuck runs whose lease expired and retries are exhausted as failed so UI never hangs forever. */
export async function reclaimStaleRuns(): Promise<number> {
  await connectDb();
  const now = new Date();
  const stale = await Models.AgentRun.find({
    status: "running",
    leaseExpiresAt: { $lte: now },
  }).lean();

  let reclaimed = 0;
  for (const run of stale) {
    if ((run.attemptCount ?? 0) < (run.maxAttempts ?? 2) && !run.cancelRequested) {
      await Models.AgentRun.updateOne(
        { _id: run._id },
        { $set: { status: "queued", leaseOwner: undefined, leaseExpiresAt: undefined } },
      );
      await Models.Trip.updateOne({ _id: run.tripId, userId: run.userId }, { $set: { status: "queued" } });
    } else {
      await Models.AgentRun.updateOne(
        { _id: run._id },
        { $set: { status: "failed", errorMessage: "Worker lease expired after max retries.", completedAt: now } },
      );
      await Models.Trip.updateOne({ _id: run.tripId, userId: run.userId }, { $set: { status: "failed" } });
    }
    reclaimed += 1;
  }
  return reclaimed;
}
