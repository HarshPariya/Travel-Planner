# Database Architecture (MongoDB Atlas)

Defined in `src/lib/db/models.ts` using Mongoose 8 (`mongodb@~6.20.0`, shared cleanly with `@auth/mongodb-adapter`).

## Collections (17)

1. `users` — Auth.js user profiles + travel preferences (`email` unique/sparse).
2. `accounts` — OAuth provider linkages (`provider + providerAccountId` unique).
3. `sessions` — Auth.js database sessions (`sessionToken` unique, TTL on `expires`).
4. `trips` — User-owned trip records (`userId + createdAt` compound index).
5. `tripPreferences` — Full validated 8-step wizard input (`tripId` unique).
6. `itineraries` — Versioned `TravelPlanV1` documents (`tripId + version` unique).
7. `hotels` — Normalized hotel options synced per trip (`tripId + externalId` unique).
8. `transportationOffers` — Normalized transport options (`tripId + externalId` unique).
9. `savedPlaces` — User shortlist (`userId + kind + title` unique).
10. `agentRuns` — Orchestrator executions + LangGraph `threadId` (`threadId` unique).
11. `agentEvents` — Sequenced user-safe SSE events (`runId + seq` unique).
12. `conversations` — Scoped AI assistant chat history (`tripId + createdAt`).
13. `bookingIntents` — Explicit user confirmation records (`idempotencyKey` unique). Zero card data!
14. `bookings` — Confirmed provider references only (`intentId` unique).
15. `providerCache` — Temporary upstream responses (MongoDB TTL index on `expiresAt`).
16. `notifications` — User alerts (`userId + read + createdAt`).
17. `auditLogs` — Security & lifecycle audit events (`createdAt`).

## Security & Compliance

- **Strict Ownership**: Every repository read/write/delete filters on server-retrieved `userId`.
- **NoSQL Injection Defense**: `stripUnsafeKeys()` strips `$` operators, dots, `__proto__`, `constructor`, and `prototype` keys before Zod parsing.
- **GDPR Export & Erasure**: `/api/user/export` streams JSON of all owned records; `/api/user/delete` requires explicit `{ confirm: "DELETE" }` and removes all 14 user-scoped collections.
