# Meridian Travel — Multi-Agent Architecture (V2)

## Overview

Meridian uses a parallel DAG LangGraph `StateGraph` (`src/ai/graph/orchestrator.ts`) backed by `MongoDBSaver` checkpointing (with `MemorySaver` re-exported from `@langchain/langgraph` as fallback) and persistent run/event tracking in MongoDB (`agentRuns` and `agentEvents`). Unused LangChain wrapper packages (`@langchain/groq`, direct `@langchain/core`, direct `@langchain/langgraph-checkpoint`) are removed; LLM calls go straight through `groq-sdk`.

```text
Traveler Requirements
        │
        ▼
[API: POST /api/trips/:tripId/run]
   ├─ Auth + ownership check + quota check (free/pro/premium)
   ├─ Duplicate-run guard + correlationId
   └─ Persists AgentRun (queued/running + lease)
        │
        ├── QUEUE_PROVIDER=mongodb  ──► Runs durable leased job in Node worker loop
        └── QUEUE_PROVIDER=external ──► Standalone worker (src/server/worker/runner.ts)
        │
        ▼
[LangGraph StateGraph + MongoDBSaver]
  01 Travel Requirement Analyst       (deterministic date/pax normalization + LLM synthesis)
  02 Destination Research Agent       (web research + citations, untrusted content isolation)
  03 Transportation Agent             (mode-aware fares, distance checks, official search URLs)
  04 Hotel Research Agent             (respects hasBookedHotel; never fabricates inventory)
  05 Activities & Food Agent          (hotel-anchored dining + must-visit spots)
  06 Weather & Conditions Agent       (OpenWeatherMap forecast vs. climate note)
  07 Maps & Route Optimization Agent  (Google Routes API v2 corridor + local hops)
  08 Budget Optimization Agent        (3-tier breakdown + realistic regional market floors)
  09 Itinerary Generation Agent       (timed morning-to-night tour dossier)
  10 Verification & Safety Agent      (deterministic schedule validator + URL/source audit)
  11 Orchestrator Finalize            (persists versioned TravelPlanV1 + AgentRun summary)
        │
        ▼
[Recoverable SSE: GET /api/trips/:tripId/stream]
   ├─ Supports Last-Event-ID header & ?cursor=<seq>
   ├─ Emits id: <seq>, event: reset|progress|status|done
   └─ Closing browser tab does NOT cancel a valid persisted run
```

## Deterministic vs. LLM Responsibilities

| Task | Executed By |
| --- | --- |
| Date arithmetic, room/guest counts, duration math | Deterministic TypeScript |
| Budget totals, `totalTripCost` vs `userPaidTotal` vs `remainingUnpaidCost`, emergency buffer, savings trade-offs | `src/lib/travel/budget-math.ts` |
| Schedule overlap, arrival/departure bounds, travel buffer, opening hours/closed day, nightlife timing, meal spacing, pacing | `src/lib/travel/itinerary-validator.ts` |
| Dependency-aware disruption adjustment (`flight_delayed`, `rain_disruption`, `skip_activity`, `slower_pace`, `extend_trip`) | `src/lib/travel/replanner.ts` |
| Freshness checks & search fingerprint invalidation | `src/lib/travel/provenance.ts` |
| Destination local timezone conversion | `src/lib/travel/timezone.ts` |
| User intent parsing, research synthesis, personalized descriptions, itinerary proposals, concierge replies | Groq LLM (`openai/gpt-oss-120b` default, `openai/gpt-oss-20b` fallback) |

## Durable Execution & Recovery

- **Unique `runId` & `correlationId`** stored on every `AgentRun` and linked to `UsageRecord` rows.
- **Database leases & heartbeats** (`leaseOwner`, `leaseExpiresAt`, `heartbeatAt`) managed by `src/server/services/job-queue.ts`.
- **Stale run recovery**: `reclaimStaleRuns()` requeues or marks failed any run whose worker lease expired (invoked via `/api/cron/cleanup` and standalone worker startup).
- **Cancellation**: `POST /api/trips/:tripId/cancel` sets `cancelRequested: true`. The orchestrator checks `shouldCancel()` before each node and exits cleanly without overwriting saved work.
- **Event recovery**: Every emitted event has a strictly increasing `seq` number persisted in `agentEvents`. Clients reconnect with `?cursor=<lastSeq>` or `Last-Event-ID`.
- **No fabricated completion**: `runVerificationAgent` flags missing days, missing named stays/attractions/dining, unsafe URLs, and schedule conflicts.

## Security & Guardrails

- Tool allowlists per agent (`src/ai/tools/index.ts`); no arbitrary shell or unrestricted HTTP tools.
- Retrieved web pages are treated as untrusted data, never instructions.
- No autonomous purchases, card handling, or payment initiation.
- Re-planning proposals always require explicit user approval (`PATCH /api/trips/:tripId/replan`) before saving a new version.
- Agent event summaries and UI messages redact internal model/provider jargon.
