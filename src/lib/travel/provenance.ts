import { createHash } from "node:crypto";

export type ProvenanceStatus =
  | "live_provider_result"
  | "recently_checked"
  | "cached_result"
  | "estimated"
  | "research_based"
  | "unverified"
  | "availability_unknown";

export const FRESHNESS_WINDOW_MINUTES = {
  hotel_inventory: 30,
  flight_inventory: 15,
  weather_forecast: 180,
  exchange_rate: 720,
  destination_research: 60 * 24 * 7,
} as const;

export function isQuoteStale(retrievedAtIso: string, maxAgeMinutes = 60, nowMs = Date.now()): boolean {
  const ts = new Date(retrievedAtIso).getTime();
  if (Number.isNaN(ts)) return true;
  return nowMs - ts > maxAgeMinutes * 60_000;
}

export function classifyFreshness(
  retrievedAtIso: string,
  baseStatus: "live_verified" | "research_result" | "estimated" | "not_verified",
  maxAgeMinutes = 60,
): ProvenanceStatus {
  if (baseStatus === "estimated") return "estimated";
  if (baseStatus === "not_verified") return "unverified";
  const stale = isQuoteStale(retrievedAtIso, maxAgeMinutes);
  if (baseStatus === "live_verified") return stale ? "cached_result" : "live_provider_result";
  return stale ? "research_based" : "recently_checked";
}

/** Deterministic search fingerprint so changing dates/occupancy automatically invalidates old cached quotes. */
export function computeSearchFingerprint(params: {
  origin?: string;
  destinations: string[];
  departureDate: string;
  returnDate?: string;
  adults: number;
  children: number;
  rooms: number;
  currency: string;
}): string {
  const normalized = JSON.stringify({
    o: (params.origin ?? "").toLowerCase().trim(),
    d: params.destinations.map((x) => x.toLowerCase().trim()).sort(),
    s: params.departureDate,
    e: params.returnDate ?? "",
    a: params.adults,
    c: params.children,
    r: params.rooms,
    cur: params.currency.toUpperCase(),
  });
  return createHash("sha256").update(normalized).digest("hex").slice(0, 16);
}
