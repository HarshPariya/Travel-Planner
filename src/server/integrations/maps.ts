import { getEnv } from "@/lib/env";
import { cleanText } from "@/lib/security/sanitize";
import { safeFetchJson } from "./http";

export interface PlaceResult {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  ratingCount?: number;
  websiteUri?: string;
  googleMapsUri?: string;
  priceLevel?: string;
  provider: "google_places";
  retrievedAt: string;
}

export interface RouteResult {
  distanceMeters: number;
  durationMinutes: number;
  encodedPolyline?: string;
  provider: "google_routes";
  retrievedAt: string;
}

const PLACES_HOSTS = ["places.googleapis.com"] as const;
const ROUTES_HOSTS = ["routes.googleapis.com"] as const;

export function isMapsServerConfigured(): boolean {
  return Boolean(getEnv().GOOGLE_MAPS_SERVER_API_KEY);
}

/** Places API (New) text search with minimal cost-aware field mask. */
export async function searchPlaces(query: string, maxResultCount = 6): Promise<{
  places: PlaceResult[];
  status: "live_verified" | "not_verified";
  note?: string;
}> {
  const key = getEnv().GOOGLE_MAPS_SERVER_API_KEY;
  if (!key) {
    return {
      places: [],
      status: "not_verified",
      note: "GOOGLE_MAPS_SERVER_API_KEY not configured — Places lookup skipped.",
    };
  }

  const res = await safeFetchJson<{
    places?: Array<{
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      location?: { latitude?: number; longitude?: number };
      rating?: number;
      userRatingCount?: number;
      websiteUri?: string;
      googleMapsUri?: string;
      priceLevel?: string;
    }>;
  }>("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    allowedHosts: PLACES_HOSTS,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask":
        "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.websiteUri,places.googleMapsUri,places.priceLevel",
    },
    body: JSON.stringify({
      textQuery: cleanText(query, 200),
      maxResultCount: Math.min(10, Math.max(1, maxResultCount)),
    }),
  });

  const retrievedAt = new Date().toISOString();
  const places: PlaceResult[] = (res.places ?? [])
    .filter((p) => p.id && p.location?.latitude !== undefined && p.location?.longitude !== undefined)
    .map((p) => ({
      placeId: p.id!,
      name: cleanText(p.displayName?.text ?? "Unnamed place", 140),
      address: cleanText(p.formattedAddress ?? "", 200),
      lat: p.location!.latitude!,
      lng: p.location!.longitude!,
      rating: p.rating,
      ratingCount: p.userRatingCount,
      websiteUri: p.websiteUri,
      googleMapsUri: p.googleMapsUri,
      priceLevel: p.priceLevel,
      provider: "google_places",
      retrievedAt,
    }));

  return { places, status: places.length ? "live_verified" : "not_verified" };
}

/** Routes API v2 computeRoutes with minimal field mask. */
export async function computeRoute(
  origin: string,
  destination: string,
  mode: "DRIVE" | "TRANSIT" | "WALK" = "DRIVE",
): Promise<RouteResult | null> {
  const key = getEnv().GOOGLE_MAPS_SERVER_API_KEY;
  if (!key) return null;

  const res = await safeFetchJson<{
    routes?: Array<{ distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string } }>;
  }>("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    allowedHosts: ROUTES_HOSTS,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify({
      origin: { address: cleanText(origin, 180) },
      destination: { address: cleanText(destination, 180) },
      travelMode: mode,
    }),
  });

  const route = res.routes?.[0];
  if (!route) return null;
  const seconds = Number(String(route.duration ?? "0s").replace("s", "")) || 0;
  return {
    distanceMeters: route.distanceMeters ?? 0,
    durationMinutes: Math.round(seconds / 60),
    encodedPolyline: route.polyline?.encodedPolyline,
    provider: "google_routes",
    retrievedAt: new Date().toISOString(),
  };
}
