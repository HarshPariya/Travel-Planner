import { detectPromptInjection, fenceUntrustedData, redactSecrets } from "@/lib/security/sanitize";
import { safeExternalUrl } from "@/lib/utils/format";

export type AgentName =
  | "orchestrator"
  | "requirement_analyst"
  | "destination_research"
  | "transportation"
  | "hotel_research"
  | "activities_food"
  | "maps_route"
  | "weather_conditions"
  | "budget_optimizer"
  | "itinerary_generator"
  | "verification_safety";

export type ToolName =
  | "web_search"
  | "places_search"
  | "compute_route"
  | "weather_lookup"
  | "currency_rate"
  | "amadeus_hotels"
  | "amadeus_flights";

/** Explicit least-privilege tool allowlist per agent (prevents unauthorized tool escalation). */
export const AGENT_TOOL_ALLOWLIST: Record<AgentName, readonly ToolName[]> = {
  orchestrator: [],
  requirement_analyst: ["currency_rate"],
  destination_research: ["web_search", "places_search"],
  transportation: ["amadeus_flights", "web_search", "compute_route", "currency_rate"],
  hotel_research: ["amadeus_hotels", "places_search", "web_search"],
  activities_food: ["places_search", "web_search"],
  maps_route: ["compute_route", "places_search"],
  weather_conditions: ["weather_lookup", "web_search"],
  budget_optimizer: ["currency_rate"],
  itinerary_generator: [],
  verification_safety: [],
};

export const EXECUTION_LIMITS = {
  maxIterations: 16,
  maxToolCallsPerAgent: 5,
  maxRunDurationMs: 120_000,
  maxPromptChars: 12_000,
  maxTokensPerCall: 2_400,
} as const;

export function assertToolAllowed(agent: AgentName, tool: ToolName) {
  if (!AGENT_TOOL_ALLOWLIST[agent].includes(tool)) {
    throw new Error(`Security violation: agent "${agent}" is not permitted to invoke tool "${tool}".`);
  }
}

export function sanitizeAgentContext(label: string, raw: string): { safe: string; flagged: boolean } {
  const detection = detectPromptInjection(raw);
  return { safe: fenceUntrustedData(label, raw, 3200), flagged: detection.flagged };
}

/** Redact accidental API keys, tokens, or connection strings from LLM/agent outputs. */
export function sanitizeOutputText(raw: string): string {
  return redactSecrets(raw);
}

/** Validate URLs returned by tools/LLMs; drops javascript:, data:, or malformed links. */
export function filterSafeUrls<T extends { url?: string; bookingUrl?: string; sourceUrl?: string }>(items: T[]): T[] {
  return items.map((item) => ({
    ...item,
    url: item.url ? (safeExternalUrl(item.url) ?? undefined) : undefined,
    bookingUrl: item.bookingUrl ? (safeExternalUrl(item.bookingUrl) ?? undefined) : undefined,
    sourceUrl: item.sourceUrl ? (safeExternalUrl(item.sourceUrl) ?? undefined) : undefined,
  }));
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  if (ms <= 0) return Promise.reject(new Error(`${label} exceeded execution deadline`));
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}
