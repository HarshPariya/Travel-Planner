# Meridian Travel — Provider Integrations & Fallback Policy

All external APIs live behind typed adapters in `src/server/integrations/*` and are cataloged in `src/server/integrations/provider-registry.ts`.

## Provider Matrix

| Capability | Provider / Module | Status | Fallback / Degradation Behavior |
| --- | --- | --- | --- |
| LLM inference | Groq (`src/server/integrations/groq.ts`) | Env-gated (`GROQ_API_KEY`) | Primary `openai/gpt-oss-120b` → fallback `openai/gpt-oss-20b`. If unavailable, preserves completed work and falls back to structured deterministic assembly with warning. |
| Web research & citations | Tavily (`src/server/integrations/tavily.ts`) | Env-gated (`TAVILY_API_KEY`) | Filters URLs through `safeExternalUrl`. Preserves original source links & timestamps. |
| Maps & routing | Google Routes API v2 (`src/server/integrations/maps.ts`) | Env-gated (`GOOGLE_MAPS_SERVER_API_KEY`) | Computes road corridor distance + duration + encoded polyline. Flags intercontinental legs clearly; degrades to distance estimate note if unavailable. |
| Interactive map UI | Google Maps JS API (`src/components/maps/TripMap.tsx`) | Env-gated (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`) | Lazy-loaded (`dynamic(..., { ssr: false })`) only on Map tab. Browser key must have HTTP-referrer & API restrictions. |
| Place & hotel discovery | Google Places API (New) | **Blocked (external GCP permission)** | Previously returned `403 PERMISSION_DENIED` on project's `Maps Server Key`. **Never treated as confirmed hotel room inventory.** Falls back to clearly labeled web research listings + direct provider links. |
| Hotel & flight live inventory | Amadeus (`src/server/integrations/amadeus.ts`) | **Requires commercial approval** | Self-Service portal retired Jul 2026; Enterprise credentials required. UI provides external booking links and manual user-reported reservation tracking instead. |
| Weather forecast | OpenWeatherMap (`src/server/integrations/weather.ts`) | Env-gated (`OPENWEATHER_API_KEY`) | Distinguishes live 5-day forecasts from seasonal climate averages. Continues planning with warning if unavailable. |
| Currency FX | Frankfurter / ECB (`src/server/integrations/currency.ts`) | Public reference API | Clearly labels converted amounts as estimates. |
| Error monitoring | Sentry (optional) | Optional env | App operates cleanly without `SENTRY_DSN`. |
| LLM tracing | LangSmith (optional) | Optional env | Disabled unless `LANGSMITH_TRACING=true` and key configured. |

## Error Classification & Retry Policy

`classifyProviderError()` and `isRetryableProviderError()` in `src/server/integrations/provider-registry.ts` ensure:

- **Retryable (bounded exponential backoff):** transient timeouts (`ETIMEDOUT`, `AbortError`), `429` rate limits, `500`/`502`/`503`/`504`.
- **Non-retryable (fail fast):** invalid credentials (`401`, `403`), malformed requests (`400`), quota exhausted without reset header.

## Freshness Windows (`src/lib/travel/provenance.ts`)

| Data Type | Default Freshness Window |
| --- | --- |
| Flight inventory | 15 minutes |
| Hotel inventory | 30 minutes |
| Weather forecast | 180 minutes |
| Exchange rate | 12 hours |
| Destination research | 7 days |

`computeSearchFingerprint()` hashes origin, sorted destinations, dates, adults, children, rooms, and currency so changing dates or occupancy invalidates stale cached results automatically.
