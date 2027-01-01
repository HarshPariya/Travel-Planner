# Security Audit Report (OWASP Top 10:2025 & AI Guardrails)

> Note: No web application can be claimed "unhackable". This document records implemented controls, known residual risks, and remediation steps.

## Implemented Controls

- **Authentication & Authorization**: Auth.js v5 with Google OAuth (production fails closed if `AUTH_SECRET` is missing), HTTP-only `SameSite=Lax` cookies (`__Secure-` prefix in production), database sessions in MongoDB, Next.js 16 `proxy.ts` CSRF `Origin`/`Sec-Fetch-Site` check on mutating API routes + cookie guard, and strict server-side `requireUser()` + `userId` ownership filters on every protected route and API handler.
- **API & Input Security**: Zod v4 strict validation (with `safeHttpUrl` rejecting `javascript:`/`data:` URLs), payload size limits (`readJsonBody`), depth-capped recursive NoSQL operator stripping (`stripUnsafeKeys`), atomic replan decision updates, complete cascade deletion of user/trip records, centralized safe error mapping with secret redaction, and per-limit sliding-window rate limiting (Upstash Redis keyed by `limit:window` with in-memory fallback, including SSE stream and GET endpoints).
- **HTTP Security Headers**: CSP (restricting scripts, frames, form-action, object-src), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and production HSTS.
- **SSRF & Redirect Defense**: `assertSafeOutboundUrl` enforces HTTPS-only, host allowlists, blocks IPv4/IPv6 private, CGNAT, link-local, loopback, and metadata hosts, and disables redirects (`redirect: "error"`). `safeRelativeRedirect` and `safeExternalUrl` prevent open redirects and `javascript:`/`data:` injection.
- **AI Security Guardrails**: Least-privilege `AGENT_TOOL_ALLOWLIST` per agent, global run deadline + per-node timeouts + cancellation checks, prompt-size caps, NFKC/zero-width normalized prompt-injection detection (`detectPromptInjection`), untrusted-data fencing (`[[UNTRUSTED_DATA]]`) across agents & `/api/places/suggest`, secret redaction on model outputs/logs (`redactSecrets`), strict Zod structured output parsing, and zero chain-of-thought exposure in SSE streams.
- **Payments & Bookings**: Zero raw card numbers or CVVs handled; idempotent `bookingIntents` with explicit user confirmation dialog.
- **Secret Hygiene**: `.gitignore` excludes `.env*` (except `.env.example`); `/api/health` returns booleans only; CI checks Git tracking for accidental `.env` commits.

## Identified Risks & Residual Risks

1. **In-memory rate limit fallback**: Local/single-node memory buckets do not share state across serverless instances. **Remediation:** Configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in production.
2. **CSP `'unsafe-inline'` for scripts/styles**: Required for Next.js inline hydration/Tailwind unless nonce-based CSP middleware is added. **Residual risk:** Low-medium; mitigated by React escaping and strict output URL filtering.
3. **External live pricing unavailable without commercial APIs**: Amadeus retired Self-Service on July 17, 2026; Enterprise credentials are required. Until connected, transport/hotel prices remain labeled `not_verified` or `estimated`.
4. **In-process background orchestration**: `startTripPlanningRun` runs asynchronously inside Node.js. On short-timeout serverless platforms, long orchestrations should move to a queue/worker (e.g., QStash/BullMQ) while keeping `MongoDBSaver` checkpointing intact.
5. **External LLM/web accuracy**: Prompt-injection fencing reduces risk but cannot mathematically guarantee 0% hallucination. Verification Agent + explicit source transparency badges mitigate user-facing impact.
6. **Dependency vulnerabilities**: Audit results are recorded directly from `npm audit` after dependency installation (see final verification summary).
