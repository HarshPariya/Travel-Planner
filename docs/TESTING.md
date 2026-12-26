# Testing Guide

## Unit & Component Tests (Vitest + React Testing Library)

```bash
npm run test
```

Covers:
- `src/__tests__/unit/security-and-validation.test.ts` — Prompt-injection detection/fencing, NoSQL operator stripping, SSRF blocking, open-redirect defense, ObjectId validation, agent tool allowlists, dangerous URL scheme filtering, and Zod travel schema validation.
- `src/__tests__/unit/orchestrator.test.ts` — Full 10-agent LangGraph `StateGraph` execution, completion events for all 11 nodes (orchestrator + 10 workers), 3-tier budget output, 6–7★ rating disclaimer, and zero fabricated live prices when provider keys are absent.
- `src/__tests__/unit/ui.test.tsx` — Landing hero headline/CTAs, clearly labeled demo testimonials, and verification badge rendering.

## Responsive E2E & Security Smoke Tests (Playwright)

```bash
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

Runs across `Desktop Chrome`, `iPhone 14`, `Pixel 7`, and `iPad Mini`:
- Verifies landing page renders with zero horizontal overflow across device viewports.
- Verifies `/dashboard` redirects unauthenticated requests to `/login`.
- Verifies `/api/trips` and `/api/user/export` reject unauthenticated requests with `401`.
- Verifies `/api/health` returns `200` without leaking any secrets.

## Live Provider Integration Testing (Manual Checklist)

Once you populate `.env`:
1. Visit `/api/health` and confirm desired flags are `true`.
2. Sign in via Google OAuth on `/login` and complete `/onboarding`.
3. Create a trip in `/dashboard/trips/new` and verify live SSE updates appear in `/trips/[tripId]`.
4. Confirm Google Places/Routes return live coordinates and Tavily returns verified URLs.
5. Adjust budget, chat with the assistant, and restore a previous version.
6. Log out, sign back in, and confirm trip persistence in MongoDB Atlas.
