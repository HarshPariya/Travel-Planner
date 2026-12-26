import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { optionalUser } from "@/lib/auth/session";
import { getOwnedTrip } from "@/server/repositories/trips";
import { getRecentEventsForTrip } from "@/server/repositories/activity";
import { AgentActivityCenter } from "@/components/agents/AgentActivityCenter";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button } from "@/components/ui/primitives";
import { formatDate, titleCasePlace } from "@/lib/utils/format";
import { isValidObjectId } from "@/lib/security/sanitize";

export const dynamic = "force-dynamic";

export default async function TripPlanningProgressPage({
  params,
  searchParams,
}: {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const user = await optionalUser();
  const { tripId } = await params;
  const query = await searchParams;
  if (!user) redirect(`/login?callbackUrl=/trips/${tripId}`);
  if (!isValidObjectId(tripId)) notFound();

  let owned;
  try {
    owned = await getOwnedTrip(user.id, tripId);
  } catch {
    notFound();
  }

  const hasPlan = Boolean(owned.latestItinerary?.plan);
  const finished =
    owned.trip.status === "completed" ||
    owned.trip.status === "incomplete" ||
    owned.trip.status === "partial";

  // Once the agent cycle completes, always take users straight to the dedicated Overview-to-Assistant page
  if (finished && hasPlan && query.view !== "progress") {
    redirect(`/trips/${tripId}/plan`);
  }

  const events = await getRecentEventsForTrip(user.id, tripId, 60, owned.trip.currentRunId ?? undefined);
  const displayTitle = `${titleCasePlace(owned.trip.origin)} → ${owned.trip.destinations.map(titleCasePlace).join(", ")}`;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 safe-pb">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <BrandLogo tone="light" href="/dashboard" />
        <div className="flex items-center gap-3">
          {hasPlan && (
            <Link href={`/trips/${tripId}/plan`}>
              <Button variant="ghost" size="sm">
                Trip overview <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          )}
          <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
          </Link>
        </div>
      </div>

      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">
          {owned.trip.totalDays}-day journey · Departs {formatDate(owned.trip.departureDate)}
        </p>
        <h1 className="mt-1 font-serif text-3xl font-normal tracking-tight text-ink sm:text-4xl">
          {displayTitle}
        </h1>
      </div>

      <AgentActivityCenter
        tripId={String(owned.trip._id)}
        initialStatus={owned.trip.status}
        initialRunId={owned.trip.currentRunId ?? undefined}
        hasExistingPlan={hasPlan}
        autoRedirectOnDone={query.view !== "progress"}
        initialEvents={events.reverse().map((e) => ({
          seq: e.seq,
          agent: e.agent,
          status: e.status,
          task: e.task,
          summary: e.summary ?? undefined,
          error: e.error ?? undefined,
          startedAt: e.startedAt ? new Date(e.startedAt).toISOString() : undefined,
          completedAt: e.completedAt ? new Date(e.completedAt).toISOString() : undefined,
        }))}
      />
    </div>
  );
}
