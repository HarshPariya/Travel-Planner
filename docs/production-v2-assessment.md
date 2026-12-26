# Meridian Travel — Production V2 Assessment

**Assessment date:** 2026-12-26  
**Repository:** `d:\Travel Planner` (Next.js `16.5.3`, React `19.3.1`, TypeScript `6.0.3`, MongoDB `7.10.1` / Mongoose `9.13.6`, LangGraph `1.8.2`, Auth.js v5 beta `5.0.0-beta.32`, Groq SDK `1.6.0`).  
**Baseline checks verified:** `HAS_GIT=False`, `npm run typecheck` (`exit 0`), `npm run test` (`3/3` files, `10/10` passed).

> **Note:** Earlier audit claims were re-checked directly against repository source files rather than assumed accurate.

## Feature & Capability Matrix (Pre-V2 Baseline)

| Area | Classification | Actual Repository State |
| --- | --- | --- |
| Next.js App Router, editorial UI, responsive layouts | Already implemented | Confirmed across `/`, `/login`, `/onboarding`, `/dashboard/*`, `/trips/[tripId]`, `/trips/[tripId]/plan`. |
| Google OAuth + MongoDB adapter | Already implemented | Lazy `MongoDBAdapter` in `src/lib/auth/config.ts`; live login depends on `.env` OAuth credentials & MongoDB reachability. |
| MongoDB persistence (17 collections + TTL indexes) | Already implemented | Confirmed in `src/lib/db/models.ts`; lacks dedicated `Reservation`, `UsageRecord`, `ReplanProposal`, and `TripCollaborator` models. |
| Groq multi-agent orchestration (LangGraph `StateGraph`) | Partially implemented | 10 sequential workers + `MongoDBSaver` checkpointing in `src/ai/graph/orchestrator.ts`; runs via unawaited `void (...)` promise inside HTTP request handler (not durable across serverless shutdowns). |
| Durable background queue, leases, cancellation & SSE cursor recovery | Missing | Uses in-memory `Set<string>` lock (`activeLocks`); no `cancel` endpoint, no stale-lease recovery, no `Last-Event-ID` cursor replay. |
| Deterministic itinerary conflict validator & repair | Partially implemented | Has semantic time-slot repair (`repairItineraryTimeSlots`) and nighttime verification check; lacks arrival/departure boundary, overlap, travel-buffer, opening-hour, and closure validation returning structured `{ valid, warnings, conflicts, missingInformation, suggestedCorrections }`. |
| Data provenance & freshness policy | Partially implemented | Has `verificationStatus`, `provider`, `sourceUrl`, `retrievedAt`; lacks expiry checks, explicit quote invalidation on date/occupancy changes, and unified provider health registry. |
| External provider adapters (Tavily, Routes, Weather, FX) | Already implemented | Separate adapters in `src/server/integrations/*` with SSRF allowlist and backoff in `http.ts`. |
| Google Places API (New) live hotel/place directory | Blocked by external credentials | Adapter implemented; GCP key previously returned `403 PERMISSION_DENIED` until enabled/checked in GCP Console. Never treated as hotel room inventory. |
| Amadeus live hotel/flight inventory | Requires provider commercial approval | Adapter preserved; Self-Service portal retired Jul 2026 (Enterprise credentials required). |
| Reservation management (manual + external) | Missing | Only `BookingIntent` (external redirect log) and unused `Booking` schema existed; no manual confirmation UI or paid/remaining budget split. |
| Dependency-aware re-planning with diff approval | Partially implemented | Concierge can trigger full `rebuild_itinerary` or budget update, immediately overwriting latest version without diff preview / explicit approval. |
| Budget math (paid vs. remaining, buffer, trade-offs) | Partially implemented | Regional market floors + `hasBookedHotel` exclusion exist, but already-paid bookings were zeroed out of total trip cost rather than tracked separately (`totalCost`, `paidAmount`, `remainingUnpaid`). |
| Usage accounting & quotas | Missing | No `UsageRecord` collection, daily run quota enforcement, or per-tier (`free`/`pro`/`premium`) limit configuration. |
| Restricted admin operations dashboard | Missing | No `/admin/ops` route or aggregated operational metrics view. |
| Active-trip companion mode & destination timezones | Missing | No mobile-first daily active-trip view with completion/skip/delay actions or destination timezone display. |
| Offline-friendly travel dossier | Partially implemented | Printable PDF (`window.print()`) exists in `ItineraryView.tsx`; no device-saved dossier with last-sync timestamp, JSON export, or clear-local-data control. |
| Collaborative trips (RBAC, invites, concurrency) | Missing | Single-owner enforcement only; no collaborator model or versioned optimistic locking API. |
| Git repository & CI execution | Missing | `.github/workflows/ci.yml` exists, but `.git` is not initialized yet. Do not push without user authorization. |
| Error monitoring & LangSmith observability | Blocked by external credentials | Optional env placeholders exist; runtime continues gracefully when omitted. |
