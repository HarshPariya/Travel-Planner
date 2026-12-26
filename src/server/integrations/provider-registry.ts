import { getIntegrationStatus } from "@/lib/env";

export type ProviderCategory =
  | "web_research"
  | "maps_geocoding"
  | "routes"
  | "weather"
  | "hotel_discovery"
  | "hotel_inventory"
  | "flight_inventory"
  | "currency"
  | "llm";

export interface ProviderDescriptor {
  id: string;
  category: ProviderCategory;
  configured: boolean;
  capabilities: string[];
  timeoutMs: number;
  maxRetries: number;
  cacheTtlMinutes: number;
  fallbackMode: string;
  commercialApprovalRequired?: boolean;
}

export function classifyProviderError(err: unknown): "auth" | "rate_limit" | "timeout" | "upstream_5xx" | "bad_response" {
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  if (msg.includes("401") || msg.includes("403") || msg.includes("unauthorized") || msg.includes("permission")) return "auth";
  if (msg.includes("429") || msg.includes("rate limit") || msg.includes("quota")) return "rate_limit";
  if (msg.includes("abort") || msg.includes("timeout") || msg.includes("timed out")) return "timeout";
  if (msg.includes("500") || msg.includes("502") || msg.includes("503") || msg.includes("504")) return "upstream_5xx";
  return "bad_response";
}

export function isRetryableProviderError(kind: ReturnType<typeof classifyProviderError>): boolean {
  return kind === "rate_limit" || kind === "timeout" || kind === "upstream_5xx";
}

export function getProviderRegistry(): ProviderDescriptor[] {
  const s = getIntegrationStatus();
  return [
    {
      id: "groq",
      category: "llm",
      configured: s.groq,
      capabilities: ["structured_json", "model_fallback"],
      timeoutMs: 45_000,
      maxRetries: 2,
      cacheTtlMinutes: 0,
      fallbackMode: "preserve_completed_work_and_allow_retry",
    },
    {
      id: "tavily",
      category: "web_research",
      configured: s.tavily,
      capabilities: ["live_search", "source_urls"],
      timeoutMs: 12_000,
      maxRetries: 2,
      cacheTtlMinutes: 60 * 24,
      fallbackMode: "degrade_with_warning",
    },
    {
      id: "google_places",
      category: "hotel_discovery",
      configured: s.googleMapsServer,
      capabilities: ["places_text_search", "ratings", "coordinates"],
      timeoutMs: 12_000,
      maxRetries: 1,
      cacheTtlMinutes: 60 * 12,
      fallbackMode: "web_listing_discovery_no_inventory_claims",
    },
    {
      id: "google_routes",
      category: "routes",
      configured: s.googleMapsServer,
      capabilities: ["compute_routes", "distance_km", "encoded_polyline"],
      timeoutMs: 12_000,
      maxRetries: 1,
      cacheTtlMinutes: 60 * 24,
      fallbackMode: "approximate_duration_labeled_estimated",
    },
    {
      id: "openweather",
      category: "weather",
      configured: s.openWeather,
      capabilities: ["5_day_forecast"],
      timeoutMs: 10_000,
      maxRetries: 1,
      cacheTtlMinutes: 180,
      fallbackMode: "seasonal_estimate_with_warning",
    },
    {
      id: "frankfurter_fx",
      category: "currency",
      configured: true,
      capabilities: ["ecb_reference_rates"],
      timeoutMs: 8_000,
      maxRetries: 1,
      cacheTtlMinutes: 720,
      fallbackMode: "static_fallback_labeled_estimated",
    },
    {
      id: "amadeus_hotels",
      category: "hotel_inventory",
      configured: s.amadeus,
      capabilities: ["live_room_offers"],
      timeoutMs: 12_000,
      maxRetries: 1,
      cacheTtlMinutes: 30,
      fallbackMode: "discovery_links_only",
      commercialApprovalRequired: true,
    },
    {
      id: "amadeus_flights",
      category: "flight_inventory",
      configured: s.amadeus,
      capabilities: ["live_flight_offers"],
      timeoutMs: 12_000,
      maxRetries: 1,
      cacheTtlMinutes: 15,
      fallbackMode: "distance_estimates_and_external_links",
      commercialApprovalRequired: true,
    },
  ];
}
