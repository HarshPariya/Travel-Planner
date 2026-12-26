# API Integrations

All external services are isolated as swappable adapters under `src/server/integrations/`. Optional services degrade gracefully and never crash startup when missing.

| Service | Env Variable(s) | Adapter | Notes |
| --- | --- | --- | --- |
| **Groq AI** | `GROQ_API_KEY`, `GROQ_MODEL` | `groq.ts` | Uses active production models (`openai/gpt-oss-120b` with `openai/gpt-oss-20b` fallback). Note: `llama-3.3-70b-versatile` was retired on Free/Dev tiers in Aug 2026. |
| **Tavily Search** | `TAVILY_API_KEY` | `tavily.ts` | Deduplicated HTTPS citations with retrieval timestamps. |
| **Google Maps (Browser)** | `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | `TripMap.tsx` | Restrict by HTTP referrer + Maps JavaScript API only. |
| **Google Maps (Server)** | `GOOGLE_MAPS_SERVER_API_KEY` | `maps.ts` | Places API (New) & Routes API v2 with strict `X-Goog-FieldMask` headers for cost control. Keep private! |
| **OpenWeatherMap** | `OPENWEATHER_API_KEY` | `weather.ts` | Live 5-day forecast; trips >5 days out are flagged as `seasonal_estimate`. |
| **Currency FX** | None (public ECB rates) | `currency.ts` | Uses Frankfurter (`api.frankfurter.dev`); always labeled as estimated reference rate. |
| **Amadeus** | `AMADEUS_CLIENT_ID`, `AMADEUS_CLIENT_SECRET`, `AMADEUS_ENV` | `amadeus.ts` | **Important:** Amadeus retired its free Self-Service portal on July 17, 2026. Live GDS access requires Enterprise commercial onboarding. |
| **Upstash Redis** | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | `rate-limit.ts` | Optional distributed sliding-window rate limiting; falls back to in-memory limiter locally. |
| **Google OAuth** | `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | `src/lib/auth/config.ts` | Authorized redirect URI: `<APP_URL>/api/auth/callback/google`. |

## Failure Handling

- Outbound HTTP requests (`http.ts`) enforce HTTPS-only URLs, strict host allowlists (SSRF guard), timeouts, response size limits, `redirect: "error"`, and exponential backoff retries on `429`/5xx.
- When a provider key is missing or fails, outputs are tagged `not_verified` or `estimated` — never presented as live verified data.
