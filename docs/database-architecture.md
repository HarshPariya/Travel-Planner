# Meridian Travel — Database Architecture (V2)

Database: **MongoDB Atlas** accessed via Mongoose (`9.13.6`) + MongoDB native driver (`7.10.1`) in `src/lib/db/mongoose.ts` and `src/lib/db/mongo-client.ts` with connection pooling and Windows loopback SRV DNS fallback (`src/lib/db/dns.ts`).

## Collections (21 Total)

### Core Auth & User Data
1. `users` — Auth.js user profiles, onboarding prefs, role (`user` | `admin`).
2. `accounts` — OAuth provider account links (Google).
3. `sessions` — Auth.js database sessions (TTL index on `expires`).
4. `notifications` — In-app user notifications (read/unread state).
5. `auditLogs` — Security & workflow audit trail.

### Trips & Planning State
6. `trips` — Owner-scoped trip header, `status` (`draft`, `queued`, `planning`, `completed`, `partially_completed`, `incomplete`, `partial`, `failed`, `cancelled`), `currentRunId`, `latestVersion`.
7. `tripPreferences` — Travelers, budget scope/currency, stay/transport preferences, `hasBookedHotel`, `mustVisitPlaces`.
8. `itineraries` — Versioned immutable `TravelPlanV1` snapshots (`tripId`, `version`, `label`).
9. `hotels` — Normalized stay options associated with trip runs.
10. `transportationOffers` — Normalized transport options associated with trip runs.
11. `savedPlaces` — User-bookmarked destinations & hotels.
12. `conversations` — Persisted AI concierge message history with `appliedVersion`.

### Durable Multi-Agent Execution
13. `agentRuns` — Unique `runId`, `correlationId`, `status`, `cancelRequested`, `attemptCount`, `maxAttempts`, `leaseOwner`, `leaseExpiresAt`, `heartbeatAt`, `lastCursor`, `completedNodes`, `usageSummary`.
14. `agentEvents` — Ordered (`seq`) progress events per `runId` powering recoverable SSE (`Last-Event-ID` / `?cursor=`).
15. `providerCache` — Temporary cached external responses with TTL expiration.

### Reservations & Legacy Redirect Logs
16. `bookingIntents` — External provider redirect confirmation records (idempotent key).
17. `bookings` — Reserved for future authorized live-inventory provider confirmations (never stores card numbers or CVVs).
18. `reservations` *(V2)* — User-reported & external booking tracker (`kind`, `title`, `provider`, `bookingReference`, `status`, `checkInOrStart`, `checkOutOrEnd`, `cancellationDeadline`, `amountPaid`, `currency`, `verificationSource: "user_reported"`).

### V2 Re-Planning, Quotas & Collaboration
19. `usageRecords` *(V2)* — Token/tool/search/maps/duration/cost accounting per user, trip, run, and `correlationId` (**120-day TTL**).
20. `replanProposals` *(V2)* — Pending dependency-aware adjustment diffs awaiting explicit user approval (**24h TTL**).
21. `tripCollaborators` *(V2)* — RBAC foundation (`owner`, `editor`, `viewer`), unique compound index `{ tripId, email }`, revoked/pending/accepted states. Private by default (no public links).

## Ownership, Safety & Retention

- Every protected API query enforces `{ userId: user.id }` server-side; client-supplied identities are ignored.
- All user IDs / route params are checked with `isValidObjectId()` and request bodies sanitized via `stripUnsafeKeys()` (blocking NoSQL operator injection).
- Temporary cache/proposal/usage collections carry automatic TTL indexes; user-created trips, itineraries, and reservations are never auto-deleted.
- User account deletion and data export APIs exist under `/api/user/export` and `/api/user/delete` (documented in `docs/production-readiness.md`).
- **Backup & Restore:** Enable MongoDB Atlas Continuous Cloud Backup (or scheduled snapshots) in staging/production and rehearse restore into a non-production cluster quarterly before relying on SLA targets.
