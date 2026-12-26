import { getEnv } from "@/lib/env";
import { safeFetchJson } from "./http";

/**
 * Amadeus Travel Adapter.
 * NOTE (verified 2026): Amadeus decommissioned its free Self-Service API portal on July 17, 2026.
 * Active credentials require an Amadeus Enterprise commercial agreement.
 * When credentials are not configured, this adapter returns `not_verified` instead of fabricating offers.
 */
export interface AmadeusStatus {
  configured: boolean;
  env: "test" | "production";
  baseHost: string;
  notice: string;
}

export function getAmadeusStatus(): AmadeusStatus {
  const env = getEnv();
  const baseHost = env.AMADEUS_ENV === "production" ? "api.amadeus.com" : "test.api.amadeus.com";
  return {
    configured: Boolean(env.AMADEUS_CLIENT_ID && env.AMADEUS_CLIENT_SECRET),
    env: env.AMADEUS_ENV,
    baseHost,
    notice:
      "Amadeus Self-Service retired July 17, 2026; Enterprise API credentials are required for live GDS flight/hotel inventory.",
  };
}

let tokenCache: { value: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  const env = getEnv();
  if (!env.AMADEUS_CLIENT_ID || !env.AMADEUS_CLIENT_SECRET) {
    throw new Error("AMADEUS_CLIENT_ID and AMADEUS_CLIENT_SECRET are required.");
  }
  if (tokenCache && tokenCache.expiresAt > Date.now() + 30_000) return tokenCache.value;

  const { baseHost } = getAmadeusStatus();
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: env.AMADEUS_CLIENT_ID,
    client_secret: env.AMADEUS_CLIENT_SECRET,
  });

  const data = await safeFetchJson<{ access_token: string; expires_in: number }>(
    `https://${baseHost}/v1/security/oauth2/token`,
    {
      method: "POST",
      allowedHosts: [baseHost],
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    },
  );
  tokenCache = { value: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 1500) * 1000 };
  return data.access_token;
}

export async function searchAmadeusHotelsByCity(cityCode: string): Promise<{
  status: "live_verified" | "not_verified";
  items: Array<{ externalId: string; name: string; cityCode: string; provider: "amadeus"; retrievedAt: string }>;
  note?: string;
}> {
  const status = getAmadeusStatus();
  if (!status.configured) {
    return { status: "not_verified", items: [], note: status.notice };
  }
  try {
    const token = await getAccessToken();
    const res = await safeFetchJson<{ data?: Array<{ hotelId?: string; name?: string; iataCode?: string }> }>(
      `https://${status.baseHost}/v1/reference-data/locations/hotels/by-city?cityCode=${encodeURIComponent(cityCode.toUpperCase().slice(0, 3))}`,
      { allowedHosts: [status.baseHost], headers: { Authorization: `Bearer ${token}` } },
    );
    const retrievedAt = new Date().toISOString();
    const items = (res.data ?? []).slice(0, 8).map((h) => ({
      externalId: h.hotelId ?? h.name ?? "hotel",
      name: h.name ?? "Unnamed property",
      cityCode: h.iataCode ?? cityCode,
      provider: "amadeus" as const,
      retrievedAt,
    }));
    return { status: items.length ? "live_verified" : "not_verified", items };
  } catch (err) {
    return {
      status: "not_verified",
      items: [],
      note: err instanceof Error ? err.message : status.notice,
    };
  }
}

export async function searchAmadeusFlights(params: {
  originCode: string;
  destinationCode: string;
  departureDate: string;
  adults: number;
  currency: string;
}): Promise<{
  status: "live_verified" | "not_verified";
  items: Array<{ externalId: string; carrier: string; duration: string; price: number; currency: string; retrievedAt: string }>;
  note?: string;
}> {
  const status = getAmadeusStatus();
  if (!status.configured) {
    return { status: "not_verified", items: [], note: status.notice };
  }
  try {
    const token = await getAccessToken();
    const qs = new URLSearchParams({
      originLocationCode: params.originCode.toUpperCase().slice(0, 3),
      destinationLocationCode: params.destinationCode.toUpperCase().slice(0, 3),
      departureDate: params.departureDate,
      adults: String(params.adults),
      currencyCode: params.currency,
      max: "5",
    });
    const res = await safeFetchJson<{
      data?: Array<{
        id?: string;
        validatingAirlineCodes?: string[];
        itineraries?: Array<{ duration?: string }>;
        price?: { total?: string; currency?: string };
      }>;
    }>(`https://${status.baseHost}/v2/shopping/flight-offers?${qs}`, {
      allowedHosts: [status.baseHost],
      headers: { Authorization: `Bearer ${token}` },
    });
    const retrievedAt = new Date().toISOString();
    const items = (res.data ?? []).map((f, idx) => ({
      externalId: f.id ?? `flight-${idx}`,
      carrier: f.validatingAirlineCodes?.[0] ?? "Carrier",
      duration: f.itineraries?.[0]?.duration ?? "",
      price: Number(f.price?.total ?? 0),
      currency: f.price?.currency ?? params.currency,
      retrievedAt,
    }));
    return { status: items.length ? "live_verified" : "not_verified", items };
  } catch (err) {
    return { status: "not_verified", items: [], note: err instanceof Error ? err.message : status.notice };
  }
}
