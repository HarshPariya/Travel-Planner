import Link from "next/link";
import { Activity, ArrowUpRight, Bookmark, Calendar, Compass, PlusCircle, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { listUserTrips } from "@/server/repositories/trips";
import { getRecentActivityForUser } from "@/server/repositories/activity";
import { formatDate, formatMoney, titleCasePlace } from "@/lib/utils/format";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { DeleteTripButton } from "@/components/dashboard/TripCardActions";

export const dynamic = "force-dynamic";

function tripStatusMeta(status: string): { label: string; tone: "teal" | "gold" | "warn" | "danger" | "neutral" } {
  switch (status) {
    case "completed":
      return { label: "Complete", tone: "teal" };
    case "incomplete":
    case "partial":
      return { label: "Incomplete", tone: "warn" };
    case "planning":
      return { label: "Planning", tone: "gold" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    default:
      return { label: "Draft", tone: "neutral" };
  }
}

export default async function DashboardPage() {
  const user = await requireUser();
  await connectDb();
  const [trips, savedCount, savedHotelsCount, activities, unreadNotifications] = await Promise.all([
    listUserTrips(user.id, 20),
    Models.SavedPlace.countDocuments({ userId: user.id }),
    Models.SavedPlace.countDocuments({ userId: user.id, kind: "hotel" }),
    getRecentActivityForUser(user.id, 6),
    Models.Notification.countDocuments({ userId: user.id, read: false }),
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = trips.filter((t) => t.departureDate >= today);
  const previous = trips.filter((t) => t.departureDate < today);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Travel Studio</p>
          <h1 className="mt-1 font-serif text-3xl font-normal tracking-tight text-ink sm:text-4xl">
            Welcome back, <em className="italic text-terracotta">{user.name?.split(" ")[0] || "Traveler"}</em>
          </h1>
          <p className="mt-1 text-sm text-muted">Manage upcoming journeys, saved stays, and live agent research.</p>
        </div>
        <Link href="/dashboard/trips/new">
          <Button variant="teal" size="lg" className="w-full sm:w-auto">
            <PlusCircle className="h-4 w-4" /> Create New Trip
          </Button>
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[
          { label: "Total Trips", value: String(trips.length), sub: "Saved journeys", icon: Compass },
          { label: "Upcoming", value: String(upcoming.length), sub: "Scheduled ahead", icon: Calendar },
          { label: "Saved Places", value: String(savedCount), sub: `${savedHotelsCount} hotel(s)`, icon: Bookmark },
          { label: "Unread Alerts", value: String(unreadNotifications), sub: "Updates & runs", icon: Activity },
        ].map(({ label, value, sub, icon: Icon }) => (
          <Card key={label} className="p-5">
            <div className="flex items-center justify-between text-muted">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.1em]">{label}</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sand text-terracotta">
                <Icon className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="mt-3 font-serif text-3xl tabular-nums text-ink">{value}</p>
            <p className="mt-0.5 text-xs text-muted">{sub}</p>
          </Card>
        ))}
      </div>

      {/* Balanced 8 / 4 Main Workspace */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Upcoming Trips */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl text-ink">Upcoming Trips</h2>
              <span className="font-mono text-[11px] text-muted">{upcoming.length} planned</span>
            </div>

            {upcoming.length === 0 ? (
              <Card className="flex flex-col items-center justify-center p-10 text-center">
                <Sparkles className="h-8 w-8 text-terracotta" />
                <p className="mt-3 font-serif text-2xl text-ink">No upcoming trips yet</p>
                <p className="mt-1 max-w-sm text-sm text-muted">
                  Launch the 8-step wizard and let our travel specialists research real places, routes, and realistic budgets.
                </p>
                <Link href="/dashboard/trips/new" className="mt-5">
                  <Button variant="teal">Plan Your First Trip</Button>
                </Link>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {upcoming.map((trip) => {
                  const displayTitle = `${titleCasePlace(trip.origin)} → ${trip.destinations.map(titleCasePlace).join(", ")}`;
                  const statusMeta = tripStatusMeta(trip.status);
                  const tripHref =
                    trip.status === "planning" || trip.status === "draft" || trip.status === "failed"
                      ? `/trips/${String(trip._id)}`
                      : `/trips/${String(trip._id)}/plan`;
                  return (
                    <Card key={String(trip._id)} className="flex h-full flex-col justify-between p-5 transition-colors hover:border-terracotta/60">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-[11px] text-muted">{trip.totalDays} days</span>
                            <DeleteTripButton tripId={String(trip._id)} title={displayTitle} />
                          </div>
                        </div>
                        <Link href={tripHref} className="group block">
                          <h3 className="mt-3 font-serif text-2xl leading-snug text-ink group-hover:text-terracotta">
                            {displayTitle}
                          </h3>
                          <p className="mt-1 text-xs text-muted">Departs {formatDate(trip.departureDate)}</p>
                        </Link>
                      </div>
                      <div className="mt-5 flex items-center justify-between border-t border-border pt-3.5">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Balanced est.</p>
                          <p className="text-base font-semibold tabular-nums text-ink">
                            {formatMoney(trip.estimatedTotal ?? 0, trip.currency ?? "USD")}
                          </p>
                        </div>
                        <Link
                          href={tripHref}
                          className="inline-flex items-center gap-1 rounded-full bg-sand px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-terracotta hover:text-white"
                        >
                          Open <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* Previous Trips */}
          <section className="space-y-3">
            <h2 className="font-serif text-2xl text-ink">Previous Trips</h2>
            {previous.length === 0 ? (
              <Card className="px-5 py-4 text-sm text-muted">
                Past journeys automatically archive here after their departure date.
              </Card>
            ) : (
              <div className="space-y-2.5">
                {previous.map((trip) => {
                  const statusMeta = tripStatusMeta(trip.status);
                  const tripHref =
                    trip.status === "planning" || trip.status === "draft" || trip.status === "failed"
                      ? `/trips/${String(trip._id)}`
                      : `/trips/${String(trip._id)}/plan`;
                  return (
                    <Link key={String(trip._id)} href={tripHref}>
                      <Card className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:border-terracotta/50">
                        <div>
                          <p className="font-semibold text-ink">{titleCasePlace(trip.title)}</p>
                          <p className="text-xs text-muted">{formatDate(trip.departureDate)}</p>
                        </div>
                        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right balanced activity panel */}
        <aside className="space-y-3.5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl text-ink">Recent Planning Activity</h2>
            <Link href="/dashboard/notifications" className="text-xs font-medium text-terracotta hover:underline">
              All alerts
            </Link>
          </div>
          <Card className="max-h-[460px] divide-y divide-border overflow-y-auto">
            {activities.length === 0 ? (
              <p className="p-5 text-sm text-muted">Agent execution summaries appear here once you generate a trip.</p>
            ) : (
              activities.map((a) => (
                <div key={String(a._id)} className="flex items-start gap-3 p-4">
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      a.status === "completed" ? "bg-sage" : "bg-terracotta"
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-terracotta">
                      {a.agent.replaceAll("_", " ")}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink">{a.summary || a.task}</p>
                  </div>
                </div>
              ))
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
