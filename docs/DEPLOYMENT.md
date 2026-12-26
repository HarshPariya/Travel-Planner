# Deployment Guide & CI/CD

## CI/CD Pipeline

GitHub Actions workflow: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)

Stages executed on every push and pull request:
1. Secret hygiene check (fails if any real `.env` file is tracked in Git).
2. `npm run lint` (ESLint flat config).
3. `npm run typecheck` (`next typegen && tsc --noEmit`).
4. `npm run test` (Vitest unit & component tests).
5. `npm audit --audit-level=high`.
6. `npm run build` (Next.js production build artifact).
7. `npm run test:e2e` (Playwright across Desktop Chrome, iPhone 14, Pixel 7, iPad Mini).

## Production Deployment Checklist

- [ ] Provision **MongoDB Atlas** cluster (M0+ with replica set for transactions) and least-privilege DB user.
- [ ] Configure Google Cloud OAuth consent screen & authorized redirect URI: `https://<your-domain>/api/auth/callback/google`.
- [ ] Generate `AUTH_SECRET` (`npx auth secret`) and 32-byte `APP_ENCRYPTION_KEY`.
- [ ] Set `NEXT_PUBLIC_APP_URL` to your HTTPS production URL.
- [ ] Restrict `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` by HTTP referrer + Maps JS API.
- [ ] Restrict `GOOGLE_MAPS_SERVER_API_KEY` by server IP/API (Places New + Routes).
- [ ] Add `GROQ_API_KEY`, `TAVILY_API_KEY`, `OPENWEATHER_API_KEY`.
- [ ] Configure `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` for distributed rate limiting.
- [ ] Schedule `POST /api/cron/cleanup` with `Authorization: Bearer <CRON_SECRET>` daily.
- [ ] Enable HTTPS-only (Vercel/Cloudflare/ALB) so `__Secure-` cookies and HSTS operate properly.
- [ ] Monitor `/api/health` and optionally enable `SENTRY_DSN` / `LANGSMITH_TRACING=true`.
