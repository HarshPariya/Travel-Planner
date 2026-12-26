"use client";

import { useState } from "react";
import { Download, HardDrive, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { TravelPlanV1 } from "@/ai/schemas/plan";
import type { ReservationRow } from "@/components/reservations/ReservationsPanel";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils/format";

function dossierKey(tripId: string) {
  return `meridian-offline-dossier:${tripId}`;
}

function readSyncedAt(tripId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(dossierKey(tripId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { syncedAt?: string };
    return parsed.syncedAt ?? null;
  } catch {
    return null;
  }
}

export function OfflineDossierCard({
  trip,
  plan,
  reservations,
}: {
  trip: { _id: string; title: string; origin: string; destinations: string[]; departureDate: string; returnDate?: string; totalDays: number };
  plan: TravelPlanV1;
  reservations: ReservationRow[];
}) {
  const [syncedAt, setSyncedAt] = useState<string | null>(() => readSyncedAt(trip._id));

  function buildPayload() {
    return {
      syncedAt: new Date().toISOString(),
      notice: "Saved copy for offline reading. Prices, live routes, and availability are NOT live when offline.",
      trip: {
        title: trip.title,
        origin: trip.origin,
        destinations: trip.destinations,
        departureDate: trip.departureDate,
        returnDate: trip.returnDate,
        totalDays: trip.totalDays,
      },
      summary: plan.tripSummary,
      hotels: plan.hotels.map((h) => ({ name: h.name, location: h.location, bookingUrl: h.bookingUrl })),
      reservations: reservations.map((r) => ({
        kind: r.kind,
        title: r.title,
        provider: r.provider,
        bookingReference: r.bookingReference,
        status: r.status,
        checkInOrStart: r.checkInOrStart,
        cancellationDeadline: r.cancellationDeadline,
      })),
      dailyItinerary: plan.dailyItinerary.map((d) => ({
        dayNumber: d.dayNumber,
        date: d.date,
        title: d.title,
        city: d.city,
        items: d.items.map((it) => ({
          time: it.time,
          title: it.title,
          location: it.location,
          notes: it.notes,
        })),
      })),
      budget: {
        currency: plan.budget.currency,
        estimatedTotal: plan.budget.estimatedTotal,
      },
      sources: plan.sources.slice(0, 20).map((s) => ({ title: s.title, url: s.url })),
    };
  }

  function saveOffline() {
    try {
      const payload = buildPayload();
      window.localStorage.setItem(dossierKey(trip._id), JSON.stringify(payload));
      setSyncedAt(payload.syncedAt);
      toast.success("Travel dossier saved to this device for offline reading.");
    } catch {
      toast.error("Could not store offline copy in browser storage.");
    }
  }

  function clearOffline() {
    try {
      window.localStorage.removeItem(dossierKey(trip._id));
      setSyncedAt(null);
      toast.success("Offline copy removed from this device.");
    } catch {
      toast.error("Could not clear local copy.");
    }
  }

  function downloadJson() {
    const blob = new Blob([JSON.stringify(buildPayload(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${trip.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-dossier.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <HardDrive className="h-4 w-4 text-sage" /> Offline Travel Dossier
            </h3>
            {syncedAt ? <Badge tone="teal">Saved on device</Badge> : <Badge tone="neutral">Not saved offline</Badge>}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Stores your summary, daily schedule, stay addresses, reservation codes, and source links locally in this
            browser — no passwords or payment info. Cached prices are never presented as live when offline.
          </p>
          {syncedAt && (
            <p className="mt-1 font-mono text-[11px] text-sage">
              Last synchronized: {formatDate(syncedAt)}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button variant="outline" size="sm" onClick={saveOffline}>
            <HardDrive className="h-3.5 w-3.5" /> {syncedAt ? "Refresh copy" : "Save offline"}
          </Button>
          <Button variant="outline" size="sm" onClick={downloadJson}>
            <Download className="h-3.5 w-3.5" /> Export JSON
          </Button>
          <Button variant="ghost" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print / PDF
          </Button>
          {syncedAt && (
            <Button variant="ghost" size="sm" onClick={clearOffline}>
              <Trash2 className="h-3.5 w-3.5 text-red-600" /> Remove copy
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
