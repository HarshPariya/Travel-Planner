"use client";

import { useMemo, useState } from "react";
import {
  BedDouble,
  Check,
  Clock,
  CloudSun,
  ExternalLink,
  MapPin,
  RotateCcw,
  SkipForward,
  TimerReset,
} from "lucide-react";
import type { TravelPlanV1 } from "@/ai/schemas/plan";
import type { ReservationRow } from "@/components/reservations/ReservationsPanel";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatTimeInTimezone, resolveDestinationTimezone } from "@/lib/travel/timezone";
import { cleanHotelName, formatDate, formatMoney, safeExternalUrl } from "@/lib/utils/format";

type ActivityMark = { status: "done" | "skipped" | "delayed"; delayMinutes?: number };
type MarkMap = Record<string, ActivityMark>;

function storageKey(tripId: string) {
  return `meridian-companion:${tripId}`;
}

function loadMarks(tripId: string): MarkMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(storageKey(tripId));
    return raw ? (JSON.parse(raw) as MarkMap) : {};
  } catch {
    return {};
  }
}

export function CompanionView({
  tripId,
  plan,
  destinations,
  reservations,
}: {
  tripId: string;
  plan: TravelPlanV1;
  destinations: string[];
  reservations: ReservationRow[];
}) {
  const tz = useMemo(() => resolveDestinationTimezone(destinations[0] ?? ""), [destinations]);
  const nowInfo = useMemo(() => formatTimeInTimezone(new Date(), tz), [tz]);

  const initialDayIdx = useMemo(() => {
    const todayMatch = plan.dailyItinerary.findIndex((d) => d.date === nowInfo.dateIso);
    return todayMatch >= 0 ? todayMatch : 0;
  }, [plan.dailyItinerary, nowInfo.dateIso]);

  const [dayIdx, setDayIdx] = useState(initialDayIdx);
  const [marks, setMarks] = useState<MarkMap>(() => loadMarks(tripId));

  const activeDay = plan.dailyItinerary[dayIdx] ?? plan.dailyItinerary[0];
  const primaryStay = cleanHotelName(plan.hotels[0]?.name) || "Check Reservations tab for stay address";
  const hotelAddress = plan.hotels[0]?.location ?? activeDay?.city ?? "";
  const hotelMapUrl = safeExternalUrl(
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${primaryStay} ${hotelAddress}`)}`,
  );

  function persistMarks(next: MarkMap) {
    setMarks(next);
    try {
      window.localStorage.setItem(storageKey(tripId), JSON.stringify(next));
    } catch {
      // storage quota ignored
    }
  }

  function mark(key: string, value: ActivityMark) {
    persistMarks({ ...marks, [key]: value });
  }

  function clearAllMarks() {
    persistMarks({});
  }

  if (!activeDay) {
    return (
      <Card className="p-6 text-center text-sm text-muted">
        Generate your itinerary first to activate mobile travel companion mode.
      </Card>
    );
  }

  const totalStops = activeDay.items.length;
  const doneCount = activeDay.items.filter((_, i) => marks[`${activeDay.dayNumber}-${i}`]?.status === "done").length;
  const nextStopIdx = activeDay.items.findIndex((_, i) => !marks[`${activeDay.dayNumber}-${i}`]?.status);
  const nextStop = nextStopIdx >= 0 ? activeDay.items[nextStopIdx] : null;
  const nextStopMapUrl = nextStop
    ? safeExternalUrl(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${nextStop.title} ${nextStop.location || activeDay.city}`)}`,
      )
    : null;

  const confirmedRes = reservations.filter((r) => r.status === "booking_confirmed");
  const dailyBudget =
    activeDay.dailyEstimatedCost > 0
      ? activeDay.dailyEstimatedCost
      : Math.round(plan.budget.estimatedTotal / Math.max(1, plan.dailyItinerary.length));

  return (
    <div className="space-y-4">
      {/* Mobile-first live day banner */}
      <Card className="border-obsidian/15 bg-obsidian p-5 text-canvas">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-canvas/70">
              Active Trip Companion · {nowInfo.tzLabel} ({tz})
            </p>
            <h2 className="mt-1 font-serif text-2xl sm:text-3xl">
              Day {activeDay.dayNumber} · {activeDay.city}
            </h2>
            <p className="mt-0.5 text-xs text-canvas/75">
              {formatDate(activeDay.date)} · Local time: {nowInfo.timeLabel}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 px-3.5 py-2 text-right">
            <p className="font-mono text-[10px] uppercase tracking-wider text-canvas/70">Progress</p>
            <p className="font-serif text-xl tabular-nums">
              {doneCount}/{totalStops} done
            </p>
          </div>
        </div>

        <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1">
          {plan.dailyItinerary.map((d, i) => (
            <button
              key={d.dayNumber}
              type="button"
              onClick={() => setDayIdx(i)}
              className={`min-h-8 shrink-0 rounded-full px-3 text-xs font-medium transition-colors ${
                i === dayIdx ? "bg-terracotta text-white" : "bg-white/10 text-canvas/85 hover:bg-white/20"
              }`}
            >
              Day {d.dayNumber}
            </button>
          ))}
        </div>
      </Card>

      {/* Quick Glance Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
            <Clock className="h-3.5 w-3.5 text-terracotta" /> Up Next
          </p>
          {nextStop ? (
            <>
              <p className="mt-1.5 text-sm font-semibold text-ink">{nextStop.title}</p>
              <p className="text-xs text-muted">{nextStop.time} · {nextStop.location || activeDay.city}</p>
              {nextStopMapUrl && (
                <a href={nextStopMapUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-terracotta hover:underline">
                  Directions <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </>
          ) : (
            <p className="mt-1.5 text-sm font-medium text-sage">All stops completed for Day {activeDay.dayNumber}.</p>
          )}
        </Card>

        <Card className="p-4">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
            <BedDouble className="h-3.5 w-3.5 text-sage" /> Home Base Stay
          </p>
          <p className="mt-1.5 text-sm font-semibold text-ink">{primaryStay}</p>
          <p className="text-xs text-muted">{hotelAddress}</p>
          {hotelMapUrl && (
            <a href={hotelMapUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-terracotta hover:underline">
              Hotel map <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </Card>

        <Card className="p-4">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">
            <CloudSun className="h-3.5 w-3.5 text-brass" /> Daily Budget &amp; Weather
          </p>
          <p className="mt-1.5 font-serif text-xl tabular-nums text-ink">
            {formatMoney(dailyBudget, plan.budget.currency)}
          </p>
          <p className="line-clamp-2 text-xs text-muted">
            {plan.weather[0]?.summary ?? "Check local forecast before stepping out."}
          </p>
        </Card>
      </div>

      {/* Checklist with Done / Skip / Delay */}
      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-sand/45 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-ink">Today&apos;s Stops — Quick Actions</h3>
            <p className="text-[11px] text-muted">Saved locally on this device so you can check off stops on the go.</p>
          </div>
          {Object.keys(marks).length > 0 && (
            <Button variant="ghost" size="sm" onClick={clearAllMarks}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset checkmarks
            </Button>
          )}
        </div>

        <ul className="divide-y divide-border/70">
          {activeDay.items.map((item, i) => {
            const key = `${activeDay.dayNumber}-${i}`;
            const st = marks[key];
            const isDone = st?.status === "done";
            const isSkipped = st?.status === "skipped";
            const isDelayed = st?.status === "delayed";
            return (
              <li
                key={key}
                className={`flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                  isDone ? "bg-sage-soft/35" : isSkipped ? "bg-canvas/80 opacity-65" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-terracotta">
                      {item.time}
                    </span>
                    <span className={`text-sm font-semibold ${isDone || isSkipped ? "line-through text-muted" : "text-ink"}`}>
                      {item.title}
                    </span>
                    {isDone && <Badge tone="teal">Done</Badge>}
                    {isSkipped && <Badge tone="neutral">Skipped</Badge>}
                    {isDelayed && <Badge tone="warn">+{st.delayMinutes ?? 30}m delayed</Badge>}
                  </div>
                  {item.location && (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                      <MapPin className="h-3 w-3 shrink-0" /> {item.location}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <Button
                    variant={isDone ? "teal" : "outline"}
                    size="sm"
                    onClick={() => mark(key, { status: "done" })}
                  >
                    <Check className="h-3.5 w-3.5" /> Done
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => mark(key, { status: "delayed", delayMinutes: (st?.delayMinutes ?? 0) + 30 })}
                  >
                    <TimerReset className="h-3.5 w-3.5" /> +30m
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => mark(key, { status: "skipped" })}
                  >
                    <SkipForward className="h-3.5 w-3.5" /> Skip
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {confirmedRes.length > 0 && (
        <Card className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Confirmed References (User-reported)</p>
          <ul className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
            {confirmedRes.map((r) => (
              <li key={r._id} className="rounded-xl border border-border bg-canvas/60 px-3 py-2">
                <p className="font-semibold text-ink">{r.title}</p>
                <p className="text-muted">
                  {r.provider}
                  {r.bookingReference ? ` · Ref: ${r.bookingReference}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
