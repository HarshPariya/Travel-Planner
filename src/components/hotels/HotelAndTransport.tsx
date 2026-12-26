"use client";

import { useState } from "react";
import { Bookmark, Bus, Car, ExternalLink, MapPin, Plane, Star, Train } from "lucide-react";
import { toast } from "sonner";
import type { HotelOption, TransportOption } from "@/ai/schemas/plan";
import { Badge, Button, Card, Input, VerificationBadge } from "@/components/ui/primitives";
import { cleanHotelName, displayProvider, formatDurationMinutes, formatMoney, safeExternalUrl } from "@/lib/utils/format";

export function HotelGrid({
  hotels,
  onSelectForBooking,
}: {
  hotels: HotelOption[];
  onSelectForBooking: (item: { itemType: "hotel"; itemId: string; itemTitle: string; provider: string; quotedPrice: number; currency: string; bookingUrl?: string }) => void;
}) {
  const [query, setQuery] = useState("");
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const filtered = hotels.filter(
    (h) => !query || h.name.toLowerCase().includes(query.toLowerCase()) || h.location.toLowerCase().includes(query.toLowerCase()),
  );
  const compared = hotels.filter((h) => compareIds.includes(h.id));

  async function saveHotel(h: HotelOption) {
    const res = await fetch("/api/saved", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "hotel",
        title: h.name,
        location: h.location,
        sourceUrl: h.bookingUrl,
        priceHint: h.pricePerNight ?? undefined,
        currency: h.currency,
      }),
    });
    if (res.ok) toast.success(`Saved ${h.name}`);
    else toast.error("Could not save hotel.");
  }

  function toggleCompare(id: string) {
    setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 3 ? prev : [...prev, id]));
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          placeholder="Filter hotels by name or neighborhood…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="max-w-xs"
        />
        <span className="text-xs text-muted">Select up to 3 properties to compare side by side</span>
      </div>

      {compared.length > 0 && (
        <Card className="overflow-x-auto p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-teal">Side-by-Side Comparison</p>
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted">
                <th className="pb-2 pr-3 font-medium">Property</th>
                <th className="pb-2 pr-3 font-medium">Review</th>
                <th className="pb-2 pr-3 font-medium">Price / night</th>
                <th className="pb-2 pr-3 font-medium">Total stay</th>
                <th className="pb-2 pr-3 font-medium">Guests</th>
                <th className="pb-2 pr-3 font-medium">Amenities</th>
                <th className="pb-2 pr-3 font-medium">Cancellation</th>
                <th className="pb-2 pr-3 font-medium">Status</th>
                <th className="pb-2 font-medium">Provider</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {compared.map((h) => (
                <tr key={h.id}>
                  <td className="py-2 pr-3 font-semibold text-navy">{cleanHotelName(h.name) || h.name}</td>
                  <td className="py-2 pr-3">{h.reviewScore ? `${h.reviewScore}/10 (${h.reviewCount ?? 0})` : "—"}</td>
                  <td className="py-2 pr-3 tabular-nums">{h.pricePerNight ? formatMoney(h.pricePerNight, h.currency) : "Verify on site"}</td>
                  <td className="py-2 pr-3 tabular-nums">{h.totalEstimatedPrice ? formatMoney(h.totalEstimatedPrice, h.currency) : "—"}</td>
                  <td className="py-2 pr-3">{h.guestCapacity ? `${h.guestCapacity}` : "—"}</td>
                  <td className="py-2 pr-3 max-w-[160px] truncate">{h.amenities.length ? h.amenities.slice(0, 3).join(", ") : "—"}</td>
                  <td className="py-2 pr-3 max-w-[140px] truncate">{h.cancellationPolicy || "Verify on site"}</td>
                  <td className="py-2 pr-3"><VerificationBadge status={h.verificationStatus} /></td>
                  <td className="py-2">{displayProvider(h.provider, h.bookingUrl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((h) => {
          const safeUrl = safeExternalUrl(h.bookingUrl);
          const isBooked = h.provider === "Your Booked Stay";
          return (
            <Card key={h.id} className={`flex flex-col justify-between p-5 ${isBooked ? "border-sage/40 bg-sage-soft/25" : ""}`}>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={isBooked ? "teal" : "navy"} className="capitalize">
                    {isBooked ? "Your Booked Stay" : h.category}
                  </Badge>
                  {isBooked ? (
                    <Badge tone="teal">Confirmed by you</Badge>
                  ) : (
                    <VerificationBadge status={h.verificationStatus} />
                  )}
                </div>
                <h3 className="mt-2.5 text-base font-semibold text-navy">{cleanHotelName(h.name) || h.name}</h3>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-gold" /> {h.location}
                </p>
                {h.reviewScore !== null && (
                  <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-ink">
                    <Star className="h-3.5 w-3.5 fill-gold text-gold" /> {h.reviewScore}/10
                    <span className="text-muted">({h.reviewCount ?? 0} reviews)</span>
                  </p>
                )}
                <p className="mt-2 text-xs text-muted">{h.starRatingNote || h.cancellationPolicy}</p>
                {h.amenities.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {h.amenities.slice(0, 4).map((am) => (
                      <span key={am} className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-muted">
                        {am}
                      </span>
                    ))}
                  </div>
                )}
                <p className="mt-3 text-lg font-semibold tabular-nums text-ink">
                  {isBooked
                    ? "Already booked"
                    : h.pricePerNight !== null
                      ? `${h.verificationStatus === "research_result" ? "~" : ""}${formatMoney(h.pricePerNight, h.currency)} / night`
                      : "Verify live rate on listing"}
                </p>
                <p className="text-[11px] text-muted">
                  {isBooked
                    ? "Excluded from remaining budget estimate · routes & dining centered here"
                    : `${h.pricePerNight !== null ? (h.verificationStatus === "live_verified" ? "Live rate · " : "From recent listing snippet (confirm live) · ") : ""}${h.roomType} · Max ${h.guestCapacity} guest(s) · ${displayProvider(h.provider, safeUrl)}`}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                {!isBooked && (
                  <Button variant={compareIds.includes(h.id) ? "teal" : "outline"} size="sm" onClick={() => toggleCompare(h.id)}>
                    {compareIds.includes(h.id) ? "Comparing" : "Compare"}
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => saveHotel(h)}>
                  <Bookmark className="h-3.5 w-3.5" /> Save
                </Button>
                {isBooked ? (
                  safeUrl && (
                    <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="ml-auto">
                      <Button variant="outline" size="sm">
                        View on Maps <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  )
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    className="ml-auto"
                    onClick={() =>
                      onSelectForBooking({
                        itemType: "hotel",
                        itemId: h.id,
                        itemTitle: cleanHotelName(h.name) || h.name,
                        provider: displayProvider(h.provider, safeUrl),
                        quotedPrice: h.totalEstimatedPrice ?? h.pricePerNight ?? 0,
                        currency: h.currency,
                        bookingUrl: safeUrl ?? undefined,
                      })
                    }
                  >
                    Book / View Deal <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export function TransportList({
  options,
  travelersTotal = 1,
  distanceKm = null,
  onSelectForBooking,
}: {
  options: TransportOption[];
  travelersTotal?: number;
  distanceKm?: number | null;
  onSelectForBooking: (item: { itemType: "transport"; itemId: string; itemTitle: string; provider: string; quotedPrice: number; currency: string; bookingUrl?: string }) => void;
}) {
  return (
    <div className="space-y-3">
      {distanceKm !== null && distanceKm > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-sand/50 px-4 py-2.5 text-xs text-muted">
          <span>
            Corridor distance: <strong className="text-ink">{distanceKm.toLocaleString()} km</strong> one-way (≈ <strong className="text-ink">{Math.round(distanceKm * 2).toLocaleString()} km</strong> round trip)
          </span>
          <span>Showing estimated one-way fare per person · always verify live rates before paying</span>
        </div>
      )}
      {options.map((t) => {
        const safeUrl = safeExternalUrl(t.bookingUrl);
        const Icon =
          t.mode === "flight"
            ? Plane
            : t.mode === "bus"
              ? Bus
              : t.mode === "car" || t.mode === "taxi" || t.mode === "rental"
                ? Car
                : Train;
        const groupTotal = t.price !== null && t.price > 0 ? t.price * Math.max(1, travelersTotal) : null;
        const badgeHint =
          t.mode === "flight"
            ? { label: "Fastest", tone: "teal" as const }
            : t.mode === "train"
              ? { label: "Best Value", tone: "gold" as const }
              : t.mode === "car" || t.mode === "rental"
                ? { label: "Road Trip", tone: "neutral" as const }
                : null;
        return (
          <Card key={t.id} className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Icon className="h-4 w-4 text-terracotta" />
                <span className="text-sm font-semibold capitalize text-ink">
                  {t.mode.replace("-", " ")} · {t.carrier.replace(/\bTrain Ac Sleeper\b/gi, "AC 3-Tier / Sleeper")}
                </span>
                {badgeHint && <Badge tone={badgeHint.tone}>{badgeHint.label}</Badge>}
                <VerificationBadge status={t.verificationStatus} />
              </div>
              <p className="text-xs text-muted">
                {t.origin} → {t.destination}
                {t.durationMinutes > 0 ? ` · ~${formatDurationMinutes(t.durationMinutes)}` : ""}
                {distanceKm !== null && distanceKm > 0 ? ` · ${distanceKm.toLocaleString()} km` : ""}
                {` · ${displayProvider(t.provider, safeUrl)}`}
              </p>
              <p className="text-xs text-muted">{t.notes}</p>
            </div>
            <div className="flex items-center gap-4 sm:shrink-0">
              <div className="text-left sm:text-right">
                <p className="text-base font-semibold tabular-nums text-ink">
                  {t.price !== null && t.price > 0
                    ? `${t.verificationStatus === "live_verified" ? "" : "~"}${formatMoney(t.price, t.currency)}`
                    : t.price === 0
                      ? "Free"
                      : "Verify fare"}
                </p>
                {t.price !== null && t.price > 0 && (
                  <p className="text-[11px] text-muted">
                    per person{groupTotal && travelersTotal > 1 ? ` · ~${formatMoney(groupTotal, t.currency)} for ${travelersTotal}` : ""}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  onSelectForBooking({
                    itemType: "transport",
                    itemId: t.id,
                    itemTitle: `${t.mode}: ${t.origin} → ${t.destination}`,
                    provider: displayProvider(t.provider, safeUrl),
                    quotedPrice: t.price ?? 0,
                    currency: t.currency,
                    bookingUrl: safeUrl ?? undefined,
                  })
                }
              >
                Check offer <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
