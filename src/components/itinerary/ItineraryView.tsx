"use client";

import { useState } from "react";
import { AlertTriangle, BedDouble, Camera, Car, CheckCircle2, Clock, Coffee, Compass, ExternalLink, Info, MapPin, Printer, Utensils } from "lucide-react";
import type { ItineraryDay, TravelPlanV1 } from "@/ai/schemas/plan";
import { Badge, Button, Card, VerificationBadge } from "@/components/ui/primitives";
import { validateItinerarySchedule } from "@/lib/travel/itinerary-validator";
import {
  cleanHotelName,
  formatDate,
  formatDurationMinutes,
  formatMoney,
  formatTimeRange,
  safeExternalUrl,
} from "@/lib/utils/format";

const CATEGORY_META: Record<
  ItineraryDay["items"][number]["category"],
  { label: string; icon: typeof Camera; chipClass: string }
> = {
  transfer: { label: "Transfer", icon: Car, chipClass: "bg-obsidian/8 text-ink border-obsidian/15" },
  hotel: { label: "Stay", icon: BedDouble, chipClass: "bg-sage-soft text-sage border-sage/25" },
  sightseeing: { label: "Sightseeing", icon: Camera, chipClass: "bg-terracotta/12 text-terracotta border-terracotta/25" },
  meal: { label: "Dining", icon: Utensils, chipClass: "bg-brass-soft text-[#7d581c] border-brass/30" },
  activity: { label: "Activity", icon: Compass, chipClass: "bg-sage-soft text-sage border-sage/25" },
  rest: { label: "Leisure", icon: Coffee, chipClass: "bg-sand text-muted border-border" },
};

function getDayPeriod(hhmm: string): { label: string; className: string } {
  const hour = Number((hhmm ?? "").split(":")[0] ?? 12);
  if (hour < 12) return { label: "Morning", className: "bg-sage-soft text-sage" };
  if (hour < 15) return { label: "Midday", className: "bg-brass-soft text-[#7d581c]" };
  if (hour < 18) return { label: "Afternoon", className: "bg-sand text-ink" };
  if (hour < 20) return { label: "Evening", className: "bg-terracotta/12 text-terracotta" };
  return { label: "Night", className: "bg-obsidian text-canvas" };
}

function detectMeals(day: ItineraryDay): string[] {
  const meals = new Set<string>();
  for (const item of day.items) {
    if (item.category !== "meal") continue;
    const text = `${item.title} ${item.notes}`.toLowerCase();
    const hour = Number(item.time.split(":")[0] ?? 12);
    if (text.includes("breakfast") || hour < 11) meals.add("Breakfast");
    else if (text.includes("lunch") || (hour >= 11 && hour < 16)) meals.add("Lunch");
    else if (text.includes("dinner") || hour >= 18) meals.add("Dinner");
    else meals.add("Snack");
  }
  return Array.from(meals);
}

export function ItineraryView({
  trip,
  plan,
  corridorDistanceKm,
  wholeJourneyKm,
}: {
  trip: { origin: string; destinations: string[]; departureDate: string; returnDate?: string; totalDays: number };
  plan: TravelPlanV1;
  corridorDistanceKm: number | null;
  wholeJourneyKm: number | null;
}) {
  const [selectedDay, setSelectedDay] = useState<number | "all">("all");
  const nights = Math.max(0, plan.dailyItinerary.length - 1);
  const travelers = Math.max(1, plan.preferences.travelersTotal);
  const primaryStay = cleanHotelName(plan.hotels[0]?.name) || `${trip.destinations[0]} recommended stay`;
  const daysToShow =
    selectedDay === "all"
      ? plan.dailyItinerary
      : plan.dailyItinerary.filter((d) => d.dayNumber === selectedDay);
  const validation = validateItinerarySchedule(plan.dailyItinerary, {
    pace: plan.preferences.travelStyle.includes("relax")
      ? "relaxed"
      : plan.preferences.travelStyle.includes("fast")
        ? "fast-paced"
        : "balanced",
    hasChildrenOrElderly: plan.preferences.companionType === "family",
  });

  return (
    <div className="space-y-5">
      {/* Tour-Operator Brochure Header */}
      <Card className="overflow-hidden border-obsidian/15 bg-surface p-0">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border bg-sand/50 px-6 py-5">
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-terracotta">
              Complete Tour Dossier · {plan.dailyItinerary.length} Days / {nights} Night{nights === 1 ? "" : "s"}
            </p>
            <h2 className="mt-1 font-serif text-2xl text-ink sm:text-3xl">
              {trip.origin} → {trip.destinations.join(" → ")}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {formatDate(trip.departureDate)}
              {trip.returnDate ? ` – ${formatDate(trip.returnDate)}` : ""}
              {` · ${travelers} traveler${travelers > 1 ? "s" : ""} (${plan.preferences.companionType}) · ${plan.preferences.rooms} room(s)`}
              {plan.preferences.foodPreferences ? ` · ${plan.preferences.foodPreferences}` : ""}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="print:hidden"
          >
            <Printer className="h-3.5 w-3.5" /> Print / Save PDF
          </Button>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-border/70 text-xs sm:grid-cols-4 sm:divide-y-0">
          <div className="px-5 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Pace</p>
            <p className="mt-0.5 font-semibold capitalize text-ink">{plan.preferences.travelStyle}</p>
          </div>
          <div className="px-5 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Stay Category</p>
            <p className="mt-0.5 font-semibold capitalize text-ink">
              {plan.preferences.accommodationType} · {plan.preferences.starRatingPreference}★ pref
            </p>
          </div>
          <div className="px-5 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Distance</p>
            <p className="mt-0.5 font-semibold text-ink">
              {wholeJourneyKm
                ? `~${wholeJourneyKm.toLocaleString()} km total`
                : corridorDistanceKm
                  ? `${corridorDistanceKm.toLocaleString()} km one-way`
                  : "Flexible corridor"}
            </p>
          </div>
          <div className="px-5 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Est. Package</p>
            <p className="mt-0.5 font-semibold tabular-nums text-ink">
              {formatMoney(plan.budget.estimatedTotal, plan.budget.currency)}{" "}
              <span className="font-normal text-muted">
                ({travelers > 1 ? `${formatMoney(Math.round(plan.budget.estimatedTotal / travelers), plan.budget.currency)}/pp` : "total"})
              </span>
            </p>
          </div>
        </div>
      </Card>

      {/* Day Jump Pills */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 print:hidden">
        <button
          type="button"
          onClick={() => setSelectedDay("all")}
          className={`min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors ${
            selectedDay === "all"
              ? "border-obsidian bg-obsidian text-white"
              : "border-border bg-surface text-ink hover:bg-sand/70"
          }`}
        >
          All {plan.dailyItinerary.length} Days
        </button>
        {plan.dailyItinerary.map((d) => (
          <button
            key={d.dayNumber}
            type="button"
            onClick={() => setSelectedDay(d.dayNumber)}
            className={`min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors ${
              selectedDay === d.dayNumber
                ? "border-terracotta bg-terracotta text-white"
                : "border-border bg-surface text-ink hover:bg-sand/70"
            }`}
          >
            Day {d.dayNumber}
          </button>
        ))}
      </div>

      {/* Honest deterministic timing & opening-hours check */}
      {(validation.conflicts.length > 0 || validation.missingInformation.length > 0) && (
        <Card className="border-[#edd0a8] bg-[#fdf3e7]/80 p-4 text-xs text-[#6f3f12]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8a4f16]" />
            <div className="space-y-1.5">
              <p className="font-semibold text-[#5f350c]">
                {validation.conflicts.some((c) => c.severity === "conflict")
                  ? "Schedule checks flagged items to review"
                  : "Confirm opening hours before departure"}
              </p>
              {validation.conflicts.slice(0, 4).map((c, idx) => (
                <p key={`${c.code}-${idx}`}>• Day {c.dayNumber}: {c.message}</p>
              ))}
              {validation.missingInformation.slice(0, 3).map((m) => (
                <p key={m} className="text-[#7c4814]">• {m}</p>
              ))}
            </div>
          </div>
        </Card>
      )}

      {/* Rich Day Cards */}
      <div className="space-y-5">
        {daysToShow.map((day, idx) => {
          const isLastDay = day.dayNumber === plan.dailyItinerary.length;
          const meals = detectMeals(day);
          const dayCost = day.dailyEstimatedCost > 0
            ? day.dailyEstimatedCost
            : Math.round(plan.budget.estimatedTotal / Math.max(1, plan.dailyItinerary.length));
          const perPersonDay = Math.round(dayCost / travelers);

          return (
            <Card key={`${day.dayNumber}-${idx}`} className="overflow-hidden p-0">
              {/* Day Header Band */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border bg-sand/45 px-5 py-4 sm:px-6">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-obsidian text-canvas">
                    <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-canvas/75">Day</span>
                    <span className="font-serif text-xl leading-none">{String(day.dayNumber).padStart(2, "0")}</span>
                  </div>
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-terracotta">
                      {formatDate(day.date)} · {day.city}
                    </p>
                    <h3 className="mt-0.5 font-serif text-xl text-ink sm:text-2xl">{day.title}</h3>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 text-muted">
                        <BedDouble className="h-3 w-3 text-sage" />
                        {isLastDay ? "Check-out & departure" : `Overnight: ${primaryStay}`}
                      </span>
                      {meals.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-brass/30 bg-brass-soft px-2.5 py-0.5 text-[#7d581c]">
                          <Utensils className="h-3 w-3" />
                          {meals.join(" · ")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Est. Day Spend</p>
                  <p className="text-base font-semibold tabular-nums text-ink">
                    {formatMoney(dayCost, plan.budget.currency)}
                  </p>
                  <p className="text-[11px] text-muted">
                    {travelers > 1 ? `≈ ${formatMoney(perPersonDay, plan.budget.currency)} / person · ` : ""}
                    {day.items.length} stop{day.items.length > 1 ? "s" : ""}
                  </p>
                </div>
              </div>

              {/* Stop-by-Stop Vertical Timeline */}
              <ol className="relative divide-y divide-border/60 px-5 sm:px-6">
                {day.items.map((item, i) => {
                  const meta = CATEGORY_META[item.category] ?? CATEGORY_META.sightseeing;
                  const Icon = meta.icon;
                  const mapUrl = safeExternalUrl(
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${item.title} ${item.location || day.city}`,
                    )}`,
                  );
                  const period = getDayPeriod(item.time);
                  const canShowMap = item.category !== "rest" && item.category !== "transfer";
                  return (
                    <li key={`${day.dayNumber}-${i}`} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
                      {/* Time column */}
                      <div className="flex shrink-0 items-center gap-2 sm:w-40 sm:flex-col sm:items-start sm:gap-1.5">
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-ink">
                          <Clock className="h-3 w-3 text-terracotta" />
                          {formatTimeRange(item.time, item.durationMinutes)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${period.className}`}>
                            {period.label}
                          </span>
                          <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-muted">
                            {formatDurationMinutes(item.durationMinutes)}
                          </span>
                        </div>
                      </div>

                      {/* Category dot + details */}
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${meta.chipClass}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-ink">{item.title}</p>
                            <Badge tone="neutral" className="text-[10px]">{meta.label}</Badge>
                          </div>
                          {item.location && (
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                              <MapPin className="h-3 w-3 shrink-0 text-terracotta" />
                              {item.location}
                            </p>
                          )}
                          {item.notes && (
                            <p className="mt-1 text-xs leading-relaxed text-muted">{item.notes}</p>
                          )}
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px]">
                            <span className="font-medium tabular-nums text-ink">
                              {item.estimatedCost > 0
                                ? `Est. ${formatMoney(item.estimatedCost, item.currency || plan.budget.currency)}`
                                : item.category === "sightseeing"
                                  ? "Check entry ticket"
                                  : "Included in budget"}
                            </span>
                            {canShowMap && mapUrl && (
                              <a
                                href={mapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-terracotta hover:underline print:hidden"
                              >
                                Directions <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 sm:pt-0.5">
                        <VerificationBadge status={item.verificationStatus} />
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Card>
          );
        })}
      </div>

      {/* Tour-Operator Summary Footer: Included vs. Verify Before Travel */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <CheckCircle2 className="h-4 w-4 text-sage" /> Included in Your Tour Plan
          </h3>
          <ul className="mt-2.5 space-y-1.5 text-xs text-muted">
            <li>• Full {plan.dailyItinerary.length}-day timed schedule with geographic grouping</li>
            <li>• {plan.hotels.length} researched stay option(s) matching your nightly room cap</li>
            <li>• {plan.attractions.length} named attraction(s) &amp; {plan.restaurants.length} dining recommendation(s)</li>
            <li>• Transport estimates, route map, and 3-tier budget breakdown</li>
          </ul>
        </Card>
        <Card className="p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Info className="h-4 w-4 text-brass" /> Verify Before Departure
          </h3>
          <ul className="mt-2.5 space-y-1.5 text-xs text-muted">
            <li>• Live hotel rates, taxes, check-in timings &amp; cancellation policies</li>
            <li>• Train/flight seat availability, baggage allowance &amp; boarding terminals</li>
            <li>• Valid photo ID, monument opening days &amp; advance entry tickets</li>
            <li>• Seasonal weather updates 5 days prior to departure</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
