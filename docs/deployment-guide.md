# Meridian Travel — Deployment Guide (V2)

## Environments

Separate **development**, **staging**, and **production** with distinct MongoDB databases, Auth secrets, Google OAuth redirect URIs, and API keys.

## Required Environment Variables

See [`.env.example`](../.env.example) for the complete annotated template.

| Variable | Dev | Staging | Prod | Notes |
| --- | --- | --- | --- | --- |
| `APP_ENV` | `development` | `staging` | `production` | Runtime environment label |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | `https://staging...` | `https://...` | HTTPS activates HSTS & `upgrade-insecure-requests` |
| `MONGODB_URI`, `MONGODB_DB_NAME` | Required | Required | Required | Use least-privilege Atlas user + IP allowlist / VPC peering |
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Required | Required | Required | Match exact Google OAuth callback URL `/api/auth/callback/google` |
| `GROQ_API_KEY`, `GROQ_MODEL` | Required for AI | Required | Required | Server-side only; never `NEXT_PUBLIC_` |
| `TAVILY_API_KEY` | Recommended | Required | Required | Live destination & stay web citations |
| `GOOGLE_MAPS_SERVER_API_KEY` | Recommended | Required | Required | Restrict to Routes API (+ Places API New once enabled) |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Optional | Recommended | Recommended | Restrict by HTTP referrer + Maps JavaScript API only |
| `OPENWEATHER_API_KEY` | Optional | Recommended | Recommended | Live 5-day weather forecast |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional | Recommended | Required | Distributed multi-instance rate limiting |
| `APP_ENCRYPTION_KEY`, `CRON_SECRET` | Optional | Required | Required | Protect `/api/cron/cleanup` scheduled stale-run recovery |
| `QUEUE_PROVIDER` | `mongodb` | `external` | `external` | `external` queues jobs for dedicated worker process |
| `WORKER_CONCURRENCY`, `AGENT_MAX_STEPS`, `AGENT_DAILY_RUN_LIMIT`, `PROVIDER_REQUEST_TIMEOUT_MS` | Optional defaults | Tune | Tune | Guardrails & cost limits |
| `SENTRY_DSN`, `LANGSMITH_API_KEY`, `LANGSMITH_TRACING` | Optional | Recommended | Recommended | Non-blocking observability |

## Architecture: Web App vs. Background Worker

Do **not** rely on serverless HTTP timeouts for long-running AI jobs in production:

1. **Web App (`npm run build && npm run start`)** — Next.js App Router on Node.js runtime (Vercel Node runtime, Fly.io, Railway, Render, or containerized ECS/Cloud Run).
2. **Background Worker (`npx tsx src/server/worker/runner.ts`)** — Deploy as a separate always-on container/service when `QUEUE_PROVIDER=external`. Set `WORKER_CONCURRENCY` appropriately and configure graceful SIGTERM restart.
3. **Scheduled Maintenance (`POST /api/cron/cleanup`)** — Call every 5–15 minutes with header `Authorization: Bearer <CRON_SECRET>` to run `reclaimStaleRuns()` and prune expired records.

## Health Endpoints

- **Liveness:** `GET /api/health?mode=live` — confirms web server process responds without exposing secrets.
- **Readiness:** `GET /api/health?mode=ready` — verifies MongoDB connectivity and reports boolean configuration flags only.

## Repository Setup (Git Not Initialized Yet)

`d:\Travel Planner` currently has `.github/workflows/ci.yml` configured, but `.git` is not initialized. Before enabling CI/CD:

1. Confirm `.env` is ignored by `.gitignore` (never commit secrets).
2. Run `git init`, inspect `git status`, commit only safe files, and connect your remote only when explicitly authorized.

## Billing Alerts, Limits & Rollback

- Configure spending caps / alerts in Groq Console, Google Cloud Billing (Maps/Routes/Places), Tavily, OpenWeatherMap, and MongoDB Atlas.
- Keep previous container/release artifact pinned for instant rollback.
- Run database index creation / migration scripts in staging first before promoting to production.
- Rehearse MongoDB Atlas snapshot restore in a non-production cluster before onboarding paying customers.
