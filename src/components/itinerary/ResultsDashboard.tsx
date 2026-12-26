"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, CloudSun, ExternalLink, ListChecks, RefreshCw, ShieldCheck, Utensils } from "lucide-react";
import { toast } from "sonner";
import type { TravelPlanV1 } from "@/ai/schemas/plan";
import { Badge, Button, Card, Skeleton, VerificationBadge } from "@/components/ui/primitives";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { SourcesPanel } from "@/components/agents/SourcesPanel";
import { HotelGrid, TransportList } from "@/components/hotels/HotelAndTransport";
import { ReservationsPanel, type ReservationRow } from "@/components/reservations/ReservationsPanel";
import { CompanionView } from "@/components/companion/CompanionView";
import { ItineraryView } from "./ItineraryView";
import { OfflineDossierCard } from "./OfflineDossierCard";
import { ReplanPreviewCard, type ReplanProposalRow } from "./ReplanPreviewCard";
import { TravelAssistant, type ChatRow, type VersionRow } from "./TravelAssistant";
import { displayProvider, formatDate, formatMoney, safeExternalUrl } from "@/lib/utils/format";

const TripMap = dynamic(() => import("@/components/maps/TripMap").then((m) => m.TripMap), {
  ssr: false,
  loading: () => <Skeleton className="h-[420px] w-full rounded-2xl" />,
});

const BudgetPanel = dynamic(() => import("./BudgetPanel").then((m) => m.BudgetPanel), {
  ssr: false,
  loading: () => <Skeleton className="h-80 w-full rounded-2xl" />,
});

type TabId =
  | "overview"
  | "itinerary"
  | "hotels"
  | "transport"
  | "food"
  | "map"
  | "budget"
  | "reservations"
  | "companion"
  | "sources"
  | "assistant";

interface BookingCandidate {
  itemType: "hotel" | "transport";
  itemId: string;
  itemTitle: string;
  provider: string;
  quotedPrice: number;
  currency: string;
  bookingUrl?: string;
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "itinerary", label: "Itinerary" },
  { id: "hotels", label: "Hotels" },
  { id: "transport", label: "Transport" },
  { id: "food", label: "Attractions & Food" },
  { id: "map", label: "Map" },
  { id: "budget", label: "Budget" },
  { id: "reservations", label: "Reservations" },
  { id: "companion", label: "Companion" },
  { id: "sources", label: "Sources" },
  { id: "assistant", label: "Assistant" },
];

/** Cleans any internal/legacy wording on older saved trips so users always read plain English. */
function humanizeWarning(raw: string): string {
  return raw
    .replace(/Google Places hotel lookup returned 403\/unavailable\s*[—-]?\s*used live web research fallback\.?/gi, "Live hotel directory is currently unavailable — stays were matched from current travel listings.")
    .replace(/Google Places API \(New\) returned 403\s*[—-]?\s*fell back to Tavily \+ Groq research for named attractions & dining\.?/gi, "Top attractions and local dining were matched from current travel guides.")
    .replace(/\bTavily \+ Groq\b/gi, "current travel research")
    .replace(/\bGroq\b/gi, "planning assistant")
    .replace(/\bTavily\b/gi, "web search")
    .replace(/\b403\b/g, "temporarily unavailable")
    .trim();
}

export function ResultsDashboard({
  trip,
  plan,
  messages,
  versions,
  bookingIntents,
  reservations = [],
  replanProposals = [],
}: {
  trip: { _id: string; title: string; origin: string; destinations: string[]; departureDate: string; returnDate?: string; totalDays: number; status: string; latestVersion: number };
  plan: TravelPlanV1;
  messages: ChatRow[];
  versions: VersionRow[];
  bookingIntents: Array<{ _id: string; itemTitle: string; provider: string; status: string; bookingUrl?: string }>;
  reservations?: ReservationRow[];
  replanProposals?: ReplanProposalRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("overview");
  const [pendingBooking, setPendingBooking] = useState<BookingCandidate | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [rerunning, setRerunning] = useState(false);

  const refresh = useCallback(() => {
    router.refresh();
  }, [router]);

  const showIncompleteBanner =
    trip.status === "incomplete" ||
    trip.status === "partial" ||
    trip.status === "failed" ||
    !plan.verification.passed;

  async function rerunPlan() {
    setRerunning(true);
    try {
      const res = await fetch(`/api/trips/${trip._id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "full" }),
      });
      if (!res.ok) throw new Error("Could not restart planning.");
      toast.success("Starting a fresh step-by-step refresh…");
      router.push(`/trips/${trip._id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not refresh your plan.");
      setRerunning(false);
    }
  }

  async function confirmBookingIntent() {
    if (!pendingBooking) return;
    setConfirming(true);
    try {
      const idempotencyKey = `${trip._id}-${pendingBooking.itemType}-${pendingBooking.itemId}`;
      const res = await fetch(`/api/trips/${trip._id}/booking-intents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...pendingBooking, idempotencyKey, confirmedByUser: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not record booking intent.");
      const safe = safeExternalUrl(json.intent?.bookingUrl ?? pendingBooking.bookingUrl);
      toast.success("Saved booking check. Always confirm live price and taxes before paying.");
      if (safe) window.open(safe, "_blank", "noopener,noreferrer");
      setPendingBooking(null);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Booking confirmation failed.");
    } finally {
      setConfirming(false);
    }
  }

  const displayWarnings = plan.warnings.map(humanizeWarning).filter(Boolean);
  const corridorLegs = plan.routes.filter((r) => r.mode === "drive" || r.distanceKm >= 25);
  const localLegs = plan.routes.filter((r) => r.mode !== "drive" && r.distanceKm < 25);
  const notesDistMatch = plan.transportation
    .map((t) => /~?([\d,]+(?:\.\d+)?)\s*km/i.exec(t.notes ?? ""))
    .find(Boolean);
  const corridorFromNotes = notesDistMatch ? Number(notesDistMatch[1]!.replace(/,/g, "")) : null;
  const corridorDistanceKm = corridorLegs.length
    ? Math.round(corridorLegs.reduce((sum, r) => sum + r.distanceKm, 0) * 10) / 10
    : corridorFromNotes && corridorFromNotes > 25
      ? Math.round(corridorFromNotes * 10) / 10
      : null;
  const primaryDriveMin = corridorLegs[0]?.durationMinutes ?? null;
  const mappedLocalKm = Math.round(localLegs.reduce((sum, r) => sum + r.distanceKm, 0) * 10) / 10;
  const estLocalSightseeingKm = Math.max(mappedLocalKm, trip.totalDays * 35);
  const wholeJourneyKm = corridorDistanceKm
    ? Math.round(corridorDistanceKm * 2 + estLocalSightseeingKm)
    : null;
  const travelersTotal = Math.max(1, plan.preferences.travelersTotal);
  const perPersonBalanced = Math.round(plan.budget.estimatedTotal / travelersTotal);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 safe-pb">
      {/* Clean top workspace header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <BrandLogo tone="light" href="/dashboard" />
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/trips/${trip._id}?view=progress`}>
            <Button variant="ghost" size="sm">
              <ListChecks className="h-3.5 w-3.5" /> Planning steps
            </Button>
          </Link>
          <Button variant="outline" size="sm" onClick={rerunPlan} disabled={rerunning}>
            <RefreshCw className={`h-3.5 w-3.5 ${rerunning ? "animate-spin" : ""}`} />
            {rerunning ? "Starting…" : "Refresh plan"}
          </Button>
          <Link href="/dashboard" className="inline-flex items-center gap-1.5 pl-1 text-xs font-medium text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
        </div>
      </div>

      {/* Trip title & budget estimate */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={showIncompleteBanner ? "warn" : "teal"}>
              {showIncompleteBanner ? `${plan.verification.completenessScore}% complete` : "Complete plan"}
            </Badge>
            {trip.latestVersion > 0 && (
              <span className="font-mono text-[11px] text-muted">Version {trip.latestVersion}</span>
            )}
          </div>
          <h1 className="mt-1.5 font-serif text-3xl font-normal tracking-tight text-ink sm:text-4xl">{trip.title}</h1>
          <p className="mt-1 text-sm text-muted">
            {trip.origin} → {trip.destinations.join(", ")} · {formatDate(trip.departureDate)}
            {trip.returnDate ? ` – ${formatDate(trip.returnDate)}` : ""} · {trip.totalDays} day(s)
            {wholeJourneyKm ? ` · ~${wholeJourneyKm.toLocaleString()} km total journey` : ""}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-muted">
            Total for all {travelersTotal} traveler{travelersTotal > 1 ? "s" : ""}
          </p>
          <p className="font-serif text-3xl tabular-nums text-ink">
            {formatMoney(plan.budget.estimatedTotal, plan.budget.currency)}
          </p>
          <p className="mb-1 text-xs text-muted">
            {travelersTotal > 1
              ? `≈ ${formatMoney(perPersonBalanced, plan.budget.currency)} per person · Balanced`
              : "Per person · Balanced estimate"}
          </p>
          <VerificationBadge status={plan.budget.verificationStatus} />
        </div>
      </div>

      {/* Completeness banner shown ONLY when details are missing */}
      {showIncompleteBanner && (
        <Card className="border-[#edd0a8] bg-[#fdf3e7] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#8a4f16]" />
              <div>
                <h2 className="text-sm font-semibold text-[#5f350c]">
                  {plan.dailyItinerary.length === 0
                    ? "This trip couldn't finish"
                    : "Your plan needs a quick refresh"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#704114]">
                  {plan.verification.missingSections?.length
                    ? `Missing: ${plan.verification.missingSections.join(", ")}. We don't mark a plan complete until every day, stay, place, meal, and source is ready.`
                    : "Some core details were missing on the last run. Refresh to complete your full itinerary."}
                </p>
              </div>
            </div>
            <Button variant="teal" size="sm" onClick={rerunPlan} disabled={rerunning}>
              <RefreshCw className={`h-3.5 w-3.5 ${rerunning ? "animate-spin" : ""}`} />
              {rerunning ? "Starting…" : "Finish & Complete Plan"}
            </Button>
          </div>
        </Card>
      )}

      {/* Clean horizontal tab bar (Overview → Assistant) */}
      <div role="tablist" aria-label="Trip sections" className="flex gap-1.5 overflow-x-auto border-b border-border pb-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-10 shrink-0 rounded-xl px-3.5 text-sm font-medium transition-colors ${
              tab === t.id
                ? "bg-obsidian text-white shadow-[0_1px_2px_rgba(23,22,20,0.16)]"
                : "bg-transparent text-muted hover:bg-sand/80 hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="flex h-full flex-col justify-between p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">One-Way Corridor</p>
              {corridorDistanceKm ? (
                <>
                  <p className="mt-1 font-serif text-2xl tabular-nums text-ink">
                    {corridorDistanceKm.toLocaleString()} km
                  </p>
                  <p className="text-[11px] text-muted">
                    {primaryDriveMin
                      ? `${trip.origin} → ${trip.destinations[0]} · ~${Math.round(primaryDriveMin / 60)}h drive`
                      : `${trip.origin} → ${trip.destinations[0]} road corridor`}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1 text-sm font-semibold text-ink">Not mapped yet</p>
                  <button
                    type="button"
                    onClick={rerunPlan}
                    disabled={rerunning}
                    className="w-fit text-[11px] font-medium text-terracotta hover:underline"
                  >
                    Calculate distance →
                  </button>
                </>
              )}
            </Card>
            <Card className="flex h-full flex-col justify-between p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Whole Journey</p>
              {wholeJourneyKm ? (
                <>
                  <p className="mt-1 font-serif text-2xl tabular-nums text-ink">
                    ~{wholeJourneyKm.toLocaleString()} km
                  </p>
                  <p className="text-[11px] text-muted">
                    Round trip + ~{Math.round(estLocalSightseeingKm)} km local
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1 text-sm font-semibold text-ink">{trip.totalDays} days total</p>
                  <p className="text-[11px] text-muted">Includes ~{Math.round(estLocalSightseeingKm)} km local est.</p>
                </>
              )}
            </Card>
            <Card className="flex h-full flex-col justify-between p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                All {travelersTotal} Traveler{travelersTotal > 1 ? "s" : ""}
              </p>
              <p className="mt-1 font-serif text-2xl tabular-nums text-ink">
                {formatMoney(plan.budget.estimatedTotal, plan.budget.currency)}
              </p>
              <p className="text-[11px] text-muted">
                {travelersTotal > 1
                  ? `≈ ${formatMoney(perPersonBalanced, plan.budget.currency)} / person · ${plan.preferences.rooms} room(s)`
                  : `Balanced · ${plan.preferences.rooms} room(s)`}
              </p>
            </Card>
            <Card className="flex h-full flex-col justify-between p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Included</p>
              <p className="mt-1 font-serif text-2xl tabular-nums text-ink">
                {plan.attractions.length + plan.restaurants.length}
              </p>
              <p className="text-[11px] text-muted">{plan.hotels.length} stay(s) · {plan.sources.length} source(s)</p>
            </Card>
          </div>

          <div className="grid items-stretch gap-5 lg:grid-cols-12">
            <Card className="flex h-full flex-col justify-between p-6 lg:col-span-7">
              <div>
                <h2 className="font-serif text-2xl text-ink">Trip Summary</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink">{plan.tripSummary}</p>
                {plan.destinations.map((d) => (
                  <div key={d.name} className="mt-5 border-t border-border pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-serif text-xl text-ink">{d.name}</h3>
                      <VerificationBadge status={d.verificationStatus} />
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">{d.overview}</p>
                    {d.highlights.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {d.highlights.map((h) => <Badge key={h} tone="navy">{h}</Badge>)}
                      </div>
                    )}
                    {d.seasonalTips.length > 0 && (
                      <div className="mt-4 rounded-xl bg-sand/55 p-3.5">
                        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-terracotta">
                          Seasonal &amp; Planning Tips
                        </p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-muted">
                          {d.seasonalTips.slice(0, 3).map((tip) => <li key={tip}>{tip}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {plan.destinations[0]?.localExperiences?.length ? (
                <div className="mt-5 border-t border-border pt-4">
                  <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-muted">
                    Worth Experiencing
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {plan.destinations[0].localExperiences.slice(0, 4).map((exp) => (
                      <p key={exp} className="rounded-lg bg-canvas px-3 py-2 text-xs text-ink">
                        {exp}
                      </p>
                    ))}
                  </div>
                </div>
              ) : null}
            </Card>

            <div className="flex flex-col gap-4 lg:col-span-5">
              <Card className="p-5">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <ShieldCheck className="h-4 w-4 text-sage" /> Plan Quality Check
                </h3>
                <p className="mt-2 text-xs text-muted">
                  {plan.verification.completenessScore}% complete · {plan.verification.checksRun} checks · {plan.sources.length} cited source(s)
                </p>
                {plan.verification.missingSections?.length > 0 && (
                  <p className="mt-2 text-xs font-medium text-[#8a4f16]">
                    Needs attention: {plan.verification.missingSections.join(", ")}
                  </p>
                )}
                {displayWarnings.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-[#7c4814]">
                    {displayWarnings.slice(0, 5).map((w) => <li key={w}>{w}</li>)}
                  </ul>
                )}
              </Card>

              <Card className="p-5">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <CloudSun className="h-4 w-4 text-brass" /> Weather &amp; Conditions
                </h3>
                {plan.weather.map((w) => (
                  <div key={w.location} className="mt-2.5 text-xs">
                    <p className="font-semibold text-ink">
                      {w.location} · <span className="capitalize text-terracotta">{w.dataKind.replace("_", " ")}</span>
                    </p>
                    <p className="mt-0.5 leading-relaxed text-muted">{w.summary}</p>
                  </div>
                ))}
              </Card>

              {bookingIntents.length > 0 && (
                <Card className="flex-1 p-5">
                  <h3 className="text-sm font-semibold text-ink">Saved Provider Checks</h3>
                  <ul className="mt-2.5 space-y-2 text-xs">
                    {bookingIntents.map((b) => (
                      <li key={b._id} className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-ink">{b.itemTitle}</span>
                        <Badge tone="neutral">
                          {b.status === "redirect_issued" ? "Link opened" : b.status.replaceAll("_", " ")}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          </div>

          <OfflineDossierCard trip={trip} plan={plan} reservations={reservations} />
        </div>
      )}

      {tab === "itinerary" && (
        <ItineraryView
          trip={trip}
          plan={plan}
          corridorDistanceKm={corridorDistanceKm}
          wholeJourneyKm={wholeJourneyKm}
        />
      )}

      {tab === "hotels" && <HotelGrid hotels={plan.hotels} onSelectForBooking={setPendingBooking} />}
      {tab === "transport" && (
        <TransportList
          options={plan.transportation}
          travelersTotal={plan.preferences.travelersTotal}
          distanceKm={corridorDistanceKm}
          onSelectForBooking={setPendingBooking}
        />
      )}

      {tab === "food" && (
        <div className="grid gap-5 md:grid-cols-2">
          <Card className="p-5">
            <h3 className="font-serif text-xl text-ink">Attractions ({plan.attractions.length})</h3>
            <ul className="mt-3 space-y-3">
              {plan.attractions.length === 0 ? (
                <li className="text-sm text-muted">Refresh this trip to discover curated attractions for your destination.</li>
              ) : (
                plan.attractions.map((a) => {
                  const safeUrl = safeExternalUrl(a.sourceUrl);
                  return (
                    <li key={a.id} className="rounded-xl border border-border p-3.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">{a.name}</span>
                        <VerificationBadge status={a.verificationStatus} />
                      </div>
                      <p className="mt-1 text-xs text-muted">{a.area} · {a.description}</p>
                      {safeUrl && (
                        <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-terracotta hover:underline">
                          Open on Google Maps <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </Card>
          <Card className="p-5">
            <h3 className="flex items-center gap-2 font-serif text-xl text-ink">
              <Utensils className="h-4 w-4 text-brass" /> Restaurants ({plan.restaurants.length})
            </h3>
            <ul className="mt-3 space-y-3">
              {plan.restaurants.length === 0 ? (
                <li className="text-sm text-muted">Refresh this trip to discover local restaurants matching your tastes.</li>
              ) : (
                plan.restaurants.map((r) => {
                  const safeUrl = safeExternalUrl(r.sourceUrl);
                  return (
                    <li key={r.id} className="rounded-xl border border-border p-3.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">{r.name}</span>
                        <VerificationBadge status={r.verificationStatus} />
                      </div>
                      <p className="mt-1 text-xs text-muted">{r.area} · {r.description}</p>
                      {safeUrl && (
                        <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-terracotta hover:underline">
                          Open on Google Maps <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </Card>
        </div>
      )}

      {tab === "map" && (
        <TripMap
          origin={trip.origin}
          destinations={trip.destinations}
          hotels={plan.hotels}
          attractions={plan.attractions}
          restaurants={plan.restaurants}
          routes={plan.routes}
        />
      )}

      {tab === "budget" && (
        <BudgetPanel
          tripId={trip._id}
          budget={plan.budget}
          travelersTotal={travelersTotal}
          totalDays={trip.totalDays}
          reservations={reservations}
          onUpdated={refresh}
        />
      )}
      {tab === "reservations" && (
        <ReservationsPanel
          tripId={trip._id}
          defaultCurrency={plan.budget.currency}
          initialReservations={reservations}
          onChanged={refresh}
        />
      )}
      {tab === "companion" && (
        <CompanionView
          tripId={trip._id}
          plan={plan}
          destinations={trip.destinations}
          reservations={reservations}
        />
      )}
      {tab === "sources" && <SourcesPanel sources={plan.sources} limitations={plan.limitations} />}
      {tab === "assistant" && (
        <div className="space-y-5">
          <ReplanPreviewCard
            tripId={trip._id}
            currency={plan.budget.currency}
            initialProposals={replanProposals}
            onApproved={refresh}
          />
          <TravelAssistant tripId={trip._id} initialMessages={messages} versions={versions} onMutated={refresh} />
        </div>
      )}

      {/* Explicit user confirmation modal before any provider booking redirect */}
      {pendingBooking && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/60 p-4">
          <Card className="w-full max-w-md p-6">
            <h2 className="font-serif text-2xl text-ink">Confirm provider redirect</h2>
            <p className="mt-2 text-sm text-muted">
              Meridian never charges cards directly or claims a reservation is complete without provider confirmation.
              Review final availability, taxes, and cancellation policies on <strong>{displayProvider(pendingBooking.provider, pendingBooking.bookingUrl)}</strong>.
            </p>
            <div className="mt-4 rounded-xl bg-canvas p-3.5 text-sm">
              <p className="font-semibold text-ink">{pendingBooking.itemTitle}</p>
              <p className="text-xs text-muted">
                Listed hint: {pendingBooking.quotedPrice > 0 ? formatMoney(pendingBooking.quotedPrice, pendingBooking.currency) : "Verify live price on provider site"}
              </p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPendingBooking(null)}>Cancel</Button>
              <Button variant="teal" onClick={confirmBookingIntent} disabled={confirming}>
                {confirming ? "Opening…" : "Continue to Provider"} <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
