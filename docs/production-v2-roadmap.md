# Meridian Travel — Production V2 Roadmap

| Release | Scope | Key Deliverables |
| --- | --- | --- |
| **V2.1 — Durable Orchestration** | Reliability & Recovery | MongoDB-backed durable job leases, stale-run recovery, cancellation endpoint, `Last-Event-ID`/cursor SSE recovery, standalone worker entrypoint (`src/server/worker/runner.ts`), provider registry with health/error classification. |
| **V2.2 — Travel Accuracy & Math** | Deterministic Validation | Structured itinerary validator (overlaps, arrival/departure windows, travel buffers, opening hours, weekly closures, nightlife, meal breaks, accessibility) + bounded repair; full `totalTripCost` / `paidAmount` / `remainingUnpaid` budget engine; provenance freshness helper; destination timezone utility. |
| **V2.3 — Reservations & Re-Planning** | Trip Lifecycle | `Reservation` collection + UI tab (manual user-reported tracking, confirmation refs, cancellation deadlines, zero raw card data); dependency-aware disruption replanner (`flight_delayed`, `rain_disruption`, `skip_activity`, `slower_pace`, `extend_trip`) with explicit side-by-side diff approval before persisting new versions. |
| **V2.4 — Cost, Quotas & Ops** | Production Governance | `UsageRecord` accounting, configurable tier quotas (`free`/`pro`/`premium`), daily run limits, liveness vs. readiness `/api/health`, admin-only `/admin/ops` dashboard, structured correlation IDs. |
| **V2.5 — Companion & Offline Dossier** | In-Trip UX | Mobile-first `Companion` tab using destination local time zone (Next activity, Done/Skip/Delay actions), on-device offline travel dossier with last-synced notice, JSON download, and clear-local-data button. |
| **V3.0 — Collaboration & Commercial Booking** | Future Expansion | `TripCollaborator` RBAC foundation (`owner`/`editor`/`viewer`, explicit sharing consent, revoke, optimistic version locking). Authorized booking/payment integrations deferred until approved commercial provider credentials exist. |
