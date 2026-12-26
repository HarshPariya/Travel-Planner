import { NextResponse } from "next/server";
import { getIntegrationStatus } from "@/lib/env";
import { connectDb } from "@/lib/db/mongoose";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

/** Liveness (`?mode=live`) vs dependency readiness (`?mode=ready`, default summary). Never leaks secrets. */
export async function GET(req: Request) {
  const mode = new URL(req.url).searchParams.get("mode") ?? "summary";
  if (mode === "live") {
    return NextResponse.json({ ok: true, mode: "live", timestamp: new Date().toISOString() });
  }

  const integrations = getIntegrationStatus();
  let dbReady = false;
  if (mode === "ready" && integrations.mongodb) {
    try {
      await connectDb();
      dbReady = mongoose.connection.readyState === 1;
    } catch {
      dbReady = false;
    }
  }

  return NextResponse.json(
    {
      ok: mode === "ready" ? dbReady : true,
      service: "meridian-ai-travel-planner",
      mode,
      timestamp: new Date().toISOString(),
      ...(mode === "ready" ? { databaseReady: dbReady } : {}),
      integrations,
    },
    { status: mode === "ready" && !dbReady ? 503 : 200 },
  );
}
