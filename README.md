# Meridian — Agentic AI Travel Planner & Booking Platform

Production-oriented full-stack travel planning platform built with **Next.js 16 (App Router)**, **TypeScript strict mode**, **Tailwind CSS v4**, **Auth.js v5 (Google OAuth)**, **MongoDB Atlas + Mongoose**, **Groq API**, and a **10-agent LangGraph.js supervisor orchestrator**.

## Core Architecture

- **10 Specialized AI Agents** (`src/ai/agents/workers.ts`) coordinated by a central **LangGraph `StateGraph` supervisor** (`src/ai/graph/orchestrator.ts`) with durable MongoDB checkpointing (`MongoDBSaver`).
- **Live Transparency UI**: Server-Sent Events (`GET /api/trips/[tripId]/stream`) streaming user-safe agent progress events directly from MongoDB `agentEvents`.
- **Honest Provenance Badges**: Every hotel, transport option, destination claim, and budget total is explicitly labeled `live_verified`, `research_result`, `estimated`, or `not_verified`. Live prices are never fabricated.
- **Interactive Scoped Assistant & Versioning**: Modify budget tiers, add destinations, or trim activities without regenerating your entire trip; restore any previous itinerary version with one click.
- **Safe Booking Intents**: Idempotent confirmation dialog directing users to official provider URLs. Zero raw card data is accepted or stored.
- **Responsive Classic Luxury Design**: Navy `#14243A`, Teal `#147D78`, Gold `#D6A85F`, Canvas `#F7F9FC`, Surface `#FFFFFF`. Tested across desktop, iPad, iPhone, and Android viewports.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Populate `.env` (already scaffolded with all required keys blank; see `.env.example`):
   - Minimum for auth + persistence: `MONGODB_URI`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`
   - Primary AI + research: `GROQ_API_KEY`, `TAVILY_API_KEY`, `GOOGLE_MAPS_SERVER_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
   - Optional: `OPENWEATHER_API_KEY`, `AMADEUS_CLIENT_ID`, `AMADEUS_CLIENT_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `APP_ENCRYPTION_KEY`, `CRON_SECRET`, `LANGSMITH_API_KEY`, `SENTRY_DSN`
3. Run development server:
   ```bash
   npm run dev
   ```
4. Check integration readiness (no secret values exposed):
   ```bash
   curl http://localhost:3000/api/health
   ```

## Scripts

- `npm run dev` — Start local dev server
- `npm run lint` — ESLint (Next.js 16 flat config)
- `npm run typecheck` — `next typegen && tsc --noEmit`
- `npm run test` — Vitest + React Testing Library
- `npm run test:e2e` — Playwright multi-viewport suite (Desktop Chrome, iPhone 14, Pixel 7, iPad Mini)
- `npm run build` — Production build
- `npm run ci` — Runs lint, typecheck, test, and build

## Documentation

- [API Integrations](docs/API_INTEGRATIONS.md)
- [Database Architecture](docs/DATABASE.md)
- [Testing Guide](docs/TESTING.md)
- [Security Audit](docs/SECURITY_AUDIT.md)
- [Deployment Checklist](docs/DEPLOYMENT.md)
