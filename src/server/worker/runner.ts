import { randomUUID } from "node:crypto";
import { getEnv } from "@/lib/env";
import { claimNextRunnableJob, reclaimStaleRuns } from "@/server/services/job-queue";
import { executeClaimedRun } from "@/server/services/planner";

const WORKER_ID = `worker-${randomUUID().slice(0, 8)}`;

/**
 * Standalone durable background worker entrypoint for deployments outside serverless HTTP handlers.
 * Run with: npx tsx --env-file=.env src/server/worker/runner.ts
 */
async function startWorker() {
  const concurrency = getEnv().WORKER_CONCURRENCY;
  console.info(`[worker] started id=${WORKER_ID} concurrency=${concurrency}`);

  let active = 0;
  const tick = async () => {
    try {
      await reclaimStaleRuns();
      while (active < concurrency) {
        const job = await claimNextRunnableJob(WORKER_ID);
        if (!job) break;
        active += 1;
        void executeClaimedRun({
          runId: String(job._id),
          userId: job.userId,
          tripId: job.tripId,
          threadId: job.threadId,
          mode: job.mode as "full" | "budget-refresh" | "resume",
          correlationId: job.correlationId ?? String(job._id),
          leaseOwner: WORKER_ID,
        }).finally(() => {
          active -= 1;
        });
      }
    } catch (err) {
      console.warn("[worker] tick error:", err instanceof Error ? err.message : err);
    }
  };

  await tick();
  setInterval(() => void tick(), 2500);
}

if (require.main === module) {
  void startWorker();
}
