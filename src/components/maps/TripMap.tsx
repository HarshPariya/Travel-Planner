"use client";

import { useEffect, useMemo } from "react";
import { APIProvider, Map, Marker, useMap } from "@vis.gl/react-google-maps";
import { ExternalLink, MapPin, Navigation } from "lucide-react";
import type { ActivityOrFood, HotelOption, RouteLeg } from "@/ai/schemas/plan";
import { Badge, Button, Card, VerificationBadge } from "@/components/ui/primitives";
import { formatDurationMinutes } from "@/lib/utils/format";

/** Standard Google encoded-polyline decoder (zero external dependency). */
function decodePolyline(encoded: string): Array<{ lat: number; lng: number }> {
  const points: Array<{ lat: number; lng: number }> = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    result = 0;
    shift = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

interface MinimalPolyline {
  setMap: (map: unknown | null) => void;
}
interface MinimalBounds {
  extend: (pt: { lat: number; lng: number }) => void;
  getCenter: () => { lat: () => number; lng: () => number };
}
interface MinimalGoogleMaps {
  maps?: {
    Polyline: new (opts: Record<string, unknown>) => MinimalPolyline;
    LatLngBounds: new () => MinimalBounds;
  };
}

function RoutePolylineOverlay({
  paths,
  markerCoords,
}: {
  paths: Array<Array<{ lat: number; lng: number }>>;
  markerCoords: Array<{ lat: number; lng: number }>;
}) {
  const map = useMap();

  useEffect(() => {
    const gm = (globalThis as { google?: MinimalGoogleMaps }).google?.maps;
    if (!map || !gm) return;
    const polylines = paths
      .filter((p) => p.length > 1)
      .map(
        (path, idx) =>
          new gm.Polyline({
            path,
            geodesic: true,
            strokeColor: idx === 0 ? "#C45D3A" : "#1F5E51",
            strokeOpacity: 0.92,
            strokeWeight: idx === 0 ? 4 : 3,
            map,
          }),
      );

    const bounds = new gm.LatLngBounds();
    let count = 0;
    for (const p of paths) for (const pt of p) { bounds.extend(pt); count++; }
    for (const m of markerCoords) { bounds.extend(m); count++; }
    if (count > 1) map.fitBounds(bounds as never, 56);
    else if (count === 1) {
      map.setCenter(bounds.getCenter() as never);
      map.setZoom(12);
    }

    return () => {
      for (const pl of polylines) pl.setMap(null);
    };
  }, [map, paths, markerCoords]);

  return null;
}

export function TripMap({
  origin,
  destinations,
  hotels,
  attractions,
  restaurants,
  routes,
}: {
  origin: string;
  destinations: string[];
  hotels: HotelOption[];
  attractions: ActivityOrFood[];
  restaurants: ActivityOrFood[];
  routes: RouteLeg[];
}) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const primaryDest = destinations[0] ?? origin;

  const decodedPaths = useMemo(
    () => routes.filter((r) => Boolean(r.polyline)).map((r) => decodePolyline(r.polyline!)),
    [routes],
  );

  const routeEndpoints = useMemo(() => {
    const out: Array<{ id: string; label: string; kind: string; lat: number; lng: number }> = [];
    const primary = decodedPaths[0];
    if (primary && primary.length >= 2) {
      out.push({ id: "origin-pin", label: `Start: ${origin}`, kind: "Origin", lat: primary[0]!.lat, lng: primary[0]!.lng });
      out.push({
        id: "dest-pin",
        label: `Destination: ${primaryDest}`,
        kind: "Destination",
        lat: primary[primary.length - 1]!.lat,
        lng: primary[primary.length - 1]!.lng,
      });
    }
    return out;
  }, [decodedPaths, origin, primaryDest]);

  const placeMarkers = [
    ...hotels.filter((h) => h.lat && h.lng).map((h) => ({ id: h.id, label: h.name, kind: "Hotel", lat: h.lat!, lng: h.lng! })),
    ...attractions.filter((a) => a.lat && a.lng).map((a) => ({ id: a.id, label: a.name, kind: "Attraction", lat: a.lat!, lng: a.lng! })),
    ...restaurants.filter((r) => r.lat && r.lng).map((r) => ({ id: r.id, label: r.name, kind: "Dining", lat: r.lat!, lng: r.lng! })),
  ];
  const allMarkers = [...routeEndpoints, ...placeMarkers];
  const center = allMarkers[0] ? { lat: allMarkers[0].lat, lng: allMarkers[0].lng } : { lat: 19.076, lng: 72.8777 };

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(primaryDest)}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl text-ink">
            Route Map: <span className="text-terracotta">{origin} → {destinations.join(" → ")}</span>
          </h3>
          {(() => {
            const corridorLegs = routes.filter((r) => r.mode === "drive" || r.distanceKm >= 25);
            const localLegs = routes.filter((r) => r.mode !== "drive" && r.distanceKm < 25);
            const corridorKm = Math.round(corridorLegs.reduce((s, r) => s + r.distanceKm, 0) * 10) / 10;
            const localKm = Math.round(localLegs.reduce((s, r) => s + r.distanceKm, 0) * 10) / 10;
            const wholeKm = corridorKm > 0 ? Math.round(corridorKm * 2 + localKm) : 0;
            if (corridorKm > 0) {
              return (
                <p className="text-xs text-muted">
                  One-way corridor: <strong className="text-ink">{corridorKm.toLocaleString()} km</strong>
                  {" · "}Whole round trip{localKm > 0 ? " + local" : ""}:{" "}
                  <strong className="text-ink">~{wholeKm.toLocaleString()} km</strong>
                  {corridorLegs[0]?.durationMinutes ? ` · ~${formatDurationMinutes(corridorLegs[0].durationMinutes)} drive` : ""}
                </p>
              );
            }
            return (
              <p className="text-xs text-muted">
                {localKm > 0
                  ? `Local sightseeing mapped: ${localKm.toLocaleString()} km · Refresh plan to include full inter-city corridor km.`
                  : "Click below to view live turn-by-turn directions across all modes."}
              </p>
            );
          })()}
        </div>
        <a href={directionsUrl} target="_blank" rel="noopener noreferrer">
          <Button variant="teal" size="sm">
            Open in Google Maps <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </a>
      </div>

      <Card className="overflow-hidden">
        {apiKey ? (
          <div className="h-[380px] w-full sm:h-[460px]">
            <APIProvider apiKey={apiKey}>
              <Map defaultCenter={center} defaultZoom={6} gestureHandling="greedy" mapTypeControl={false}>
                <RoutePolylineOverlay paths={decodedPaths} markerCoords={allMarkers} />
                {allMarkers.map((m) => (
                  <Marker
                    key={m.id}
                    position={{ lat: m.lat, lng: m.lng }}
                    title={`${m.kind}: ${m.label}`}
                    label={m.kind === "Origin" ? "A" : m.kind === "Destination" ? "B" : undefined}
                  />
                ))}
              </Map>
            </APIProvider>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center bg-sand/40 px-6 py-14 text-center">
            <MapPin className="h-9 w-9 text-terracotta" />
            <p className="mt-3 text-sm font-semibold text-ink">Interactive route map unavailable</p>
            <p className="mt-1 max-w-md text-xs text-muted">
              Use the button above to open turn-by-turn directions from {origin} to {destinations.join(", ")} in Google Maps.
            </p>
          </div>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Navigation className="h-4 w-4 text-terracotta" /> Route Legs
          </h3>
          {routes.length === 0 ? (
            <p className="mt-2 text-xs text-muted">
              No road polyline returned for this corridor (use Google Maps Directions above for flight/rail options).
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5 text-xs">
              {routes.map((r, i) => (
                <li key={`${r.from}-${r.to}-${i}`} className="flex items-center justify-between gap-2 rounded-xl bg-sand/60 p-3">
                  <div>
                    <p className="font-semibold text-ink">{r.from} → {r.to}</p>
                    <p className="capitalize text-muted">
                      {r.mode} · {r.distanceKm.toLocaleString()} km · ~{formatDurationMinutes(r.durationMinutes)}
                    </p>
                  </div>
                  <VerificationBadge status={r.verificationStatus} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-ink">Pinned Locations ({allMarkers.length})</h3>
          {allMarkers.length === 0 ? (
            <p className="mt-2 text-xs text-muted">Named places open directly in Google Maps from the Attractions & Hotels tabs.</p>
          ) : (
            <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto text-xs">
              {allMarkers.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-ink">{m.label}</span>
                  <Badge tone={m.kind === "Origin" ? "teal" : m.kind === "Destination" ? "gold" : "neutral"}>{m.kind}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
