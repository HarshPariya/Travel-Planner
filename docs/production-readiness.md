# Meridian Travel — Production Readiness Assessment (V2)

> **Honest status statement:** Meridian builds cleanly with zero CVEs and 20/20 passing unit tests, **but a passing build alone does NOT constitute full public production readiness.** Items blocked by external credentials, commercial approvals, staging soak tests, or uninitialized Git must be completed before opening to paying public traffic.

## Feature Readiness Matrix

| Feature Area | Status | Notes |
| --- | --- | --- |
| Core editorial UI, responsive layouts, PWA manifest | Implemented and tested | Built & preserved intact across V2. |
| Google OAuth + Auth.js + MongoDB session persistence | Implemented awaiting live browser re-verification | Interactive sign-in requires browser round-trip against live MongoDB Atlas & GCP OAuth callbacks. |
| Durable run leases, heartbeats, cancellation & SSE cursor recovery | Implemented and tested (unit + build) | `job-queue.ts`, `planner.ts`, `cancel/route.ts`, `stream/route.ts`, `AgentActivityCenter.tsx`, standalone `worker/runner.ts`. Needs staging soak test with `QUEUE_PROVIDER=external`. |
| Deterministic itinerary conflict validator + bounded repair | Implemented and tested | Wired into `runVerificationAgent` and `ItineraryView.tsx`. Missing opening hours explicitly flagged as requiring confirmation. |
| Budget ledger (`totalTripCost` / `userPaidTotal` / `remainingUnpaidCost`) | Implemented and tested | Wired into `BudgetPanel.tsx` backed by `ReservationsPanel.tsx`. Never double-counts confirmed reservations or hides sunk cost. |
| Provenance, freshness windows & search fingerprints | Implemented and tested | `src/lib/travel/provenance.ts` + `src/server/integrations/provider-registry.ts`. |
| Manual reservation tracker (zero card/CVV fields) | Implemented and tested (build + API auth) | Labeled `User-reported`. Live provider checkout awaits approved inventory partner. |
| Dependency-aware re-planning + diff approval preview | Implemented and tested | `replanner.ts`, `replan/route.ts`, `ReplanPreviewCard.tsx`. Requires explicit approval before creating a new version. |
| Usage accounting, tier quotas (`free`/`pro`/`premium`) & `/admin/ops` | Implemented and tested (build + unit) | Aggregated admin view gated by `user.role === "admin"`. Zero credentials or private prompts exposed. |
| Mobile-first Travel Companion mode + destination timezones | Implemented and tested (build + unit) | `CompanionView.tsx` saves checkmarks locally on device. |
| Offline travel dossier (device storage disclosure + JSON + Print/PDF) | Implemented and tested (build) | `OfflineDossierCard.tsx` with clear sync timestamp and delete local copy button. |
| Collaboration RBAC foundation (`owner`/`editor`/`viewer`) | Partially implemented | Database model + owner-only `/api/trips/[tripId]/collaborators` API implemented; UI invite/voting screens intentionally scoped for next release so core reliability shipped first. |
| Google Places API (New) live hotel/place directory | Blocked by external credentials | Previous audit recorded `403 PERMISSION_DENIED` — enable & attach to `Maps Server Key` in Google Cloud Console. |
| Amadeus live hotel & flight booking inventory | Blocked (commercial approval) | Self-Service portal retired Jul 2026; Enterprise credentials required. |
| Sentry / LangSmith observability | Implemented awaiting live credentials | Optional; graceful no-op when omitted. |
| Authenticated Playwright E2E suite & MongoDB backup restore drill | Not implemented / not executed yet | Recommended before public launch. |

## Remaining Risks & Pre-Launch Checklist

1. **Initialize Git & CI:** `.git` is not initialized yet in `d:\Travel Planner`. Verify `.env` stays gitignored before initializing and running `.github/workflows/ci.yml`.
2. **External Worker Deployment:** Run `src/server/worker/runner.ts` as an always-on container with `QUEUE_PROVIDER=external` in staging/production rather than relying on serverless HTTP request lifespans.
3. **Distributed Rate Limiting:** Configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for multi-instance production deployments.
4. **GCP Keys & Restrictions:** Enable **Places API (New)** on the server key, confirm HTTP-referrer restrictions on `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, and set billing alerts.
5. **Security & Privacy Review:** Conduct qualified external penetration testing, verify `/api/user/export` & `/api/user/delete` end-to-end against staging Atlas, and confirm continuous snapshot backups restore cleanly.
6. **Recommended Next Release (V2.1):**
   - Authenticated Playwright E2E covering full create → refresh → reconnect → replan diff → approve → restore → manual reservation → export journey.
   - Collaboration UI (invite dialog, editor suggestion approval, hotel/destination voting, optimistic concurrency version guard).
   - Authorized live hotel/flight inventory adapter once commercial partner credentials are approved.
