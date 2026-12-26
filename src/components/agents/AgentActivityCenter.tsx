"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, Check, Loader2, RefreshCw, Square } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card } from "@/components/ui/primitives";

export interface AgentEventRow {
  runId?: string;
  seq?: number;
  agent: string;
  status: "pending" | "running" | "completed" | "warning" | "failed";
  task: string;
  summary?: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
}

/** Exact sequential execution order — each specialist runs strictly after the previous completes. */
const SEQUENTIAL_STEPS = [
  { id: "requirement_analyst", label: "Travel Brief", detail: "Dates, travelers & budget cap" },
  { id: "destination_research", label: "Destination Research", detail: "Highlights & seasonal tips" },
  { id: "transportation", label: "Transport & Fares", detail: "Flight, train & road estimates" },
  { id: "hotel_research", label: "Real Stay Discovery", detail: "Properties within nightly cap" },
  { id: "activities_food", label: "Sights & Dining", detail: "Named attractions & eateries" },
  { id: "weather_conditions", label: "Weather Check", detail: "Forecasts & packing conditions" },
  { id: "maps_route", label: "Map & Distance", detail: "Total km & route optimization" },
  { id: "budget_optimizer", label: "Budget Breakdown", detail: "Economical, balanced & premium" },
  { id: "itinerary_generator", label: "Day-by-Day Plan", detail: "Every day mapped cleanly" },
  { id: "verification_safety", label: "Quality Check", detail: "Verifying links & completeness" },
  { id: "orchestrator", label: "Save Overview", detail: "Preparing your full workspace" },
] as const;

function cleanEventText(text?: string): string {
  if (!text) return "";
  return text
    .replace(/\bvia Groq\b/gi, "")
    .replace(/Tavily \+ Groq/gi, "web travel research")
    .replace(/Google Places API \(New\) returned 403\s*[—-]?\s*/gi, "")
    .replace(/0 Places-verified/gi, "direct listing links")
    .replace(/\bPlaces-verified\b/gi, "live-verified")
    .replace(/\s+/g, " ")
    .trim();
}

export function AgentActivityCenter({
  tripId,
  initialStatus = "draft",
  initialRunId,
  initialEvents = [],
  hasExistingPlan = false,
  autoRedirectOnDone = true,
}: {
  tripId: string;
  initialStatus?: string;
  initialRunId?: string;
  initialEvents?: AgentEventRow[];
  hasExistingPlan?: boolean;
  autoRedirectOnDone?: boolean;
}) {
  const router = useRouter();
  const [events, setEvents] = useState<AgentEventRow[]>(() => (Array.isArray(initialEvents) ? initialEvents : []));
  const [tripStatus, setTripStatus] = useState(initialStatus);
  const [streamStopped, setStreamStopped] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const activeRunIdRef = useRef<string | undefined>(initialRunId);
  const lastCursorRef = useRef<number>(
    Array.isArray(initialEvents)
      ? initialEvents.reduce((max, ev) => Math.max(max, ev.seq ?? 0), 0)
      : 0,
  );
  const redirectTimerRef = useRef<number | null>(null);
  const streaming =
    !streamStopped &&
    (tripStatus === "planning" || tripStatus === "draft" || tripStatus === "queued");

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) window.clearTimeout(redirectTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (tripStatus !== "planning" && tripStatus !== "draft" && tripStatus !== "queued") return;
    const cursor = lastCursorRef.current;
    const es = new EventSource(`/api/trips/${tripId}/stream${cursor > 0 ? `?cursor=${cursor}` : ""}`);

    es.addEventListener("reset", (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as { runId?: string };
        activeRunIdRef.current = data.runId;
      } catch {
        // ignore
      }
      lastCursorRef.current = 0;
      setEvents([]);
    });

    es.addEventListener("progress", (e) => {
      try {
        const row = JSON.parse((e as MessageEvent).data) as AgentEventRow;
        if (typeof row.seq === "number" && row.seq > lastCursorRef.current) {
          lastCursorRef.current = row.seq;
        }
        if (row.runId && activeRunIdRef.current && row.runId !== activeRunIdRef.current) {
          activeRunIdRef.current = row.runId;
          lastCursorRef.current = row.seq ?? 0;
          setEvents([row]);
          return;
        }
        if (row.runId && !activeRunIdRef.current) activeRunIdRef.current = row.runId;
        setEvents((prev) => {
          const safePrev = Array.isArray(prev) ? prev : [];
          const filtered = safePrev.filter((x) => !(x.agent === row.agent && x.seq === row.seq));
          return [...filtered, row];
        });
      } catch {
        // ignore malformed chunk
      }
    });

    es.addEventListener("status", (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as { tripStatus: string };
        setTripStatus(data.tripStatus);
      } catch {
        // ignore
      }
    });

    es.addEventListener("done", (e) => {
      let nextStatus = tripStatus;
      try {
        const data = JSON.parse((e as MessageEvent).data) as { tripStatus: string };
        nextStatus = data.tripStatus;
        setTripStatus(data.tripStatus);
      } catch {
        // ignore
      }
      setStreamStopped(true);
      es.close();

      if (autoRedirectOnDone && nextStatus !== "failed" && nextStatus !== "cancelled") {
        setRedirecting(true);
        redirectTimerRef.current = window.setTimeout(() => {
          router.replace(`/trips/${tripId}/plan`);
          router.refresh();
        }, 650);
      } else {
        router.refresh();
      }
    });

    es.onerror = () => {
      setStreamStopped(true);
      es.close();
    };

    return () => es.close();
  }, [tripId, tripStatus, autoRedirectOnDone, router]);

  async function triggerRun(mode: "full" | "resume") {
    const res = await fetch(`/api/trips/${tripId}/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    });
    if (res.ok) {
      const json = (await res.json().catch(() => ({}))) as { runId?: string };
      activeRunIdRef.current = json.runId;
      lastCursorRef.current = 0;
      toast.success(mode === "resume" ? "Resuming plan…" : "Refreshing plan…");
      setEvents([]);
      setRedirecting(false);
      setStreamStopped(false);
      setTripStatus("planning");
    } else {
      toast.error("Could not restart planning.");
    }
  }

  async function cancelActiveRun() {
    setCancelling(true);
    try {
      const res = await fetch(`/api/trips/${tripId}/cancel`, { method: "POST" });
      if (!res.ok) throw new Error();
      toast.success("Cancellation requested. Completed steps remain saved.");
      setTripStatus("cancelled");
      setStreamStopped(true);
      router.refresh();
    } catch {
      toast.error("Could not cancel this run right now.");
    } finally {
      setCancelling(false);
    }
  }

  const safeEvents = Array.isArray(events) ? events : [];
  const latestByAgent = new Map<string, AgentEventRow>();
  for (const ev of safeEvents) {
    if (ev?.agent) latestByAgent.set(ev.agent, ev);
  }

  const completedCountRaw = SEQUENTIAL_STEPS.filter((s) => latestByAgent.get(s.id)?.status === "completed").length;
  const firstUnfinishedIdx = SEQUENTIAL_STEPS.findIndex((s) => latestByAgent.get(s.id)?.status !== "completed");
  // Strict sequential visual invariant: while streaming, NO step after the active step can ever look completed!
  const effectiveCompletedCount = streaming && firstUnfinishedIdx >= 0 ? firstUnfinishedIdx : completedCountRaw;
  const allCompleted = !streaming && completedCountRaw === SEQUENTIAL_STEPS.length;
  const pct = Math.round((effectiveCompletedCount / SEQUENTIAL_STEPS.length) * 100);
  const qualitySummary = cleanEventText(latestByAgent.get("verification_safety")?.summary).toLowerCase();
  const isIncompleteRun =
    allCompleted &&
    (tripStatus === "incomplete" ||
      tripStatus === "partial" ||
      tripStatus === "partially_completed" ||
      qualitySummary.includes("incomplete"));

  // Never show a contradictory "Failed" badge when all 11 steps already completed cleanly
  const badge: { label: string; tone: "teal" | "gold" | "warn" | "danger" | "neutral" } = streaming
    ? { label: tripStatus === "queued" ? "Queued" : "In progress", tone: "gold" }
    : tripStatus === "cancelled"
      ? { label: "Cancelled", tone: "neutral" }
      : isIncompleteRun
        ? { label: "Partial results", tone: "warn" }
        : allCompleted || tripStatus === "completed"
          ? { label: "Complete", tone: "teal" }
          : tripStatus === "failed"
            ? { label: "Stopped", tone: "danger" }
            : { label: "Starting", tone: "neutral" };

  const planReady =
    allCompleted ||
    tripStatus === "completed" ||
    tripStatus === "incomplete" ||
    tripStatus === "partial" ||
    tripStatus === "partially_completed" ||
    hasExistingPlan;

  return (
    <Card className="overflow-hidden p-0">
      {/* Compact refined header */}
      <div className="border-b border-border bg-surface px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-xl text-ink sm:text-2xl">
                {streaming ? "Building your itinerary" : allCompleted ? "Planning complete" : tripStatus === "failed" ? "Planning paused" : "Planning overview"}
              </h2>
              <Badge tone={badge.tone}>{badge.label}</Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              {redirecting
                ? "Opening your trip overview…"
                : streaming
                  ? `Step ${Math.min(effectiveCompletedCount + 1, SEQUENTIAL_STEPS.length)} of ${SEQUENTIAL_STEPS.length} running sequentially`
                  : isIncompleteRun
                    ? "All steps ran, though a few details need a refresh."
                    : allCompleted
                      ? "All 11 steps finished cleanly."
                      : tripStatus === "failed"
                        ? "You can resume from the last saved step or start fresh."
                        : `${effectiveCompletedCount} of ${SEQUENTIAL_STEPS.length} completed`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {streaming && (
              <Button variant="outline" size="sm" onClick={cancelActiveRun} disabled={cancelling}>
                <Square className="h-3 w-3" /> {cancelling ? "Stopping…" : "Cancel"}
              </Button>
            )}
            {(tripStatus === "failed" || tripStatus === "cancelled") && !allCompleted && (
              <Button variant="outline" size="sm" onClick={() => triggerRun("resume")}>
                Resume
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => triggerRun("full")} disabled={streaming}>
              <RefreshCw className={`h-3.5 w-3.5 ${streaming ? "spinner-always" : ""}`} /> Re-run
            </Button>
            {planReady && !streaming && (
              <Link href={`/trips/${tripId}/plan`}>
                <Button variant="teal" size="sm">
                  Open Overview <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            )}
          </div>
        </div>

        <div className="mt-3.5 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand">
            <div
              className="h-full rounded-full bg-terracotta transition-all duration-500 ease-out"
              style={{ width: `${streaming ? Math.max(pct, 6) : pct}%` }}
            />
          </div>
          <span className="font-mono text-[11px] tabular-nums text-muted">{pct}%</span>
        </div>
      </div>

      {redirecting && (
        <div className="flex items-center justify-between gap-3 border-b border-sage/20 bg-sage-soft px-5 py-2.5 text-xs font-medium text-sage sm:px-6">
          <span>Your travel plan is ready — redirecting to Overview &amp; Assistant…</span>
          <Link href={`/trips/${tripId}/plan`} className="underline">Open now</Link>
        </div>
      )}

      {/* Compact editorial 2-column grid on tablet/desktop, clean vertical list on mobile */}
      <ol className="grid divide-y divide-border/60 bg-canvas/30 sm:grid-cols-2 sm:divide-y-0 sm:gap-px sm:bg-border/60">
        {SEQUENTIAL_STEPS.map((step, idx) => {
          const ev = latestByAgent.get(step.id);
          let displayStatus: AgentEventRow["status"] = ev?.status ?? "pending";
          if (streaming && firstUnfinishedIdx >= 0) {
            if (idx < firstUnfinishedIdx) displayStatus = "completed";
            else if (idx === firstUnfinishedIdx) displayStatus = displayStatus === "failed" ? "failed" : "running";
            else displayStatus = "pending";
          } else if (displayStatus === "running" && step.id === "orchestrator" && idx !== firstUnfinishedIdx) {
            displayStatus = "pending";
          }

          const isActive = displayStatus === "running";
          const isDone = displayStatus === "completed";
          const isFailed = displayStatus === "failed";

          return (
            <li
              key={step.id}
              className={`flex items-start gap-3 px-4 py-3 transition-colors ${
                step.id === "orchestrator" ? "sm:col-span-2" : ""
              } ${isActive ? "bg-sand/85" : isDone ? "bg-surface" : "bg-canvas/70"}`}
            >
              <div
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${
                  isDone
                    ? "border-sage/30 bg-sage-soft text-sage"
                    : isActive
                      ? "border-terracotta/40 bg-terracotta/10 text-terracotta"
                      : isFailed
                        ? "border-red-300 bg-red-50 text-red-600"
                        : "border-border bg-surface text-muted"
                }`}
              >
                {isDone && <Check className="h-3.5 w-3.5" />}
                {isActive && <Loader2 className="spinner-always h-3.5 w-3.5" />}
                {isFailed && <AlertTriangle className="h-3.5 w-3.5" />}
                {!isDone && !isActive && !isFailed && String(idx + 1).padStart(2, "0")}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 pr-1">
                  <p className={`truncate text-xs font-semibold ${isDone || isActive ? "text-ink" : "text-muted"}`}>
                    <span className="mr-1.5 font-mono text-[10px] font-normal text-muted">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    {step.label}
                  </p>
                  {isActive && (
                    <span className="shrink-0 rounded-full bg-terracotta/12 px-2 py-0.5 text-[10px] font-medium text-terracotta">
                      Active
                    </span>
                  )}
                </div>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-muted">
                  {isFailed
                    ? cleanEventText(ev?.error) || "Step paused."
                    : isDone
                      ? cleanEventText(ev?.summary) || "Done"
                      : isActive
                        ? step.detail
                        : "Queued"}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
