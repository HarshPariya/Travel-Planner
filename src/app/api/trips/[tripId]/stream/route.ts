import { requireUser } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { isValidObjectId } from "@/lib/security/sanitize";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Recoverable Server-Sent Events stream reading persisted agentEvents from MongoDB.
 * Supports reconnection via `Last-Event-ID` header or `?cursor=` query param without duplicate events.
 */
export async function GET(req: Request, ctx: { params: Promise<{ tripId: string }> }) {
  try {
    const user = await requireUser();
    const { tripId } = await ctx.params;
    if (!isValidObjectId(tripId)) throw new AppError("Invalid trip ID.", 400, "BAD_ID");
    const rl = await checkRateLimit(`trip-stream:${user.id}`, 12, 60_000);
    if (!rl.allowed) throw new AppError("Too many live stream connections.", 429, "RATE_LIMITED");

    await connectDb();
    const trip = await Models.Trip.findOne({ _id: tripId, userId: user.id }).lean();
    if (!trip) throw new AppError("Trip not found.", 404, "NOT_FOUND");

    const url = new URL(req.url);
    const cursorParam = req.headers.get("last-event-id") ?? url.searchParams.get("cursor") ?? "0";
    let lastSeq = Math.max(0, Number.parseInt(cursorParam, 10) || 0);
    let lastRunId = trip.currentRunId ?? "";
    const encoder = new TextEncoder();
    let closed = false;

    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: string, data: unknown, id?: number) => {
          if (closed) return;
          const idLine = typeof id === "number" ? `id: ${id}\n` : "";
          controller.enqueue(encoder.encode(`${idLine}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };

        req.signal.addEventListener("abort", () => {
          closed = true;
          try {
            controller.close();
          } catch {
            // already closed
          }
        });

        let polls = 0;
        while (!closed && polls < 180) {
          polls += 1;
          const currentTrip = await Models.Trip.findOne({ _id: tripId, userId: user.id })
            .select("status currentRunId latestVersion")
            .lean();
          if (!currentTrip) break;

          if (currentTrip.currentRunId && currentTrip.currentRunId !== lastRunId) {
            lastRunId = currentTrip.currentRunId;
            lastSeq = 0;
            send("reset", { runId: lastRunId });
          }

          if (lastRunId) {
            const events = await Models.AgentEvent.find({
              runId: lastRunId,
              tripId,
              userId: user.id,
              seq: { $gt: lastSeq },
            })
              .sort({ seq: 1 })
              .lean();

            for (const ev of events) {
              lastSeq = ev.seq;
              send(
                "progress",
                {
                  runId: lastRunId,
                  seq: ev.seq,
                  agent: ev.agent,
                  status: ev.status,
                  task: ev.task,
                  summary: ev.summary,
                  error: ev.error,
                  startedAt: ev.startedAt,
                  completedAt: ev.completedAt,
                },
                ev.seq,
              );
            }
          }

          send("status", {
            tripStatus: currentTrip.status,
            latestVersion: currentTrip.latestVersion,
            runId: lastRunId,
            cursor: lastSeq,
          });

          if (currentTrip.status !== "planning" && currentTrip.status !== "draft" && currentTrip.status !== "queued") {
            send("done", { tripStatus: currentTrip.status, latestVersion: currentTrip.latestVersion, cursor: lastSeq });
            break;
          }

          await new Promise<void>((resolve) => {
            if (closed) return resolve();
            const onAbort = () => {
              clearTimeout(timer);
              resolve();
            };
            const timer = setTimeout(() => {
              req.signal.removeEventListener("abort", onAbort);
              resolve();
            }, 1000);
            req.signal.addEventListener("abort", onAbort, { once: true });
          });
        }

        closed = true;
        try {
          controller.close();
        } catch {
          // ignore
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
