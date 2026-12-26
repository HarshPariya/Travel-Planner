import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, ArrowLeft, CheckCircle2, Cpu, Users, XCircle } from "lucide-react";
import { optionalUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { getProviderRegistry } from "@/server/integrations/provider-registry";
import { Badge, Card } from "@/components/ui/primitives";
import { BrandLogo } from "@/components/ui/BrandLogo";

export const dynamic = "force-dynamic";

export default async function AdminOpsPage() {
  const user = await optionalUser();
  if (!user) redirect("/login?callbackUrl=/admin/ops");
  if (user.role !== "admin") redirect("/dashboard");

  await connectDb();
  const [totalUsers, activeTrips, queuedRuns, activeRuns, completedRuns, failedRuns, usageAgg, recentErrors] =
    await Promise.all([
      Models.User.countDocuments(),
      Models.Trip.countDocuments(),
      Models.AgentRun.countDocuments({ status: "queued" }),
      Models.AgentRun.countDocuments({ status: "running" }),
      Models.AgentRun.countDocuments({ status: "completed" }),
      Models.AgentRun.countDocuments({ status: "failed" }),
      Models.UsageRecord.aggregate<{ _id: null; calls: number; avgMs: number; estCost: number }>([
        { $group: { _id: null, calls: { $sum: "$toolCalls" }, avgMs: { $avg: "$durationMs" }, estCost: { $sum: "$estimatedCostUsd" } } },
      ]),
      Models.AgentRun.find({ status: "failed" }).sort({ updatedAt: -1 }).limit(8).select("tripId errorMessage updatedAt").lean(),
    ]);

  const providers = getProviderRegistry();
  const usage = usageAgg[0] ?? { calls: 0, avgMs: 0, estCost: 0 };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <BrandLogo tone="light" href="/dashboard" />
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
        </Link>
      </div>

      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Restricted Operations</p>
        <h1 className="mt-1 font-serif text-3xl text-ink">System Health &amp; Metrics</h1>
        <p className="mt-1 text-sm text-muted">Aggregated platform usage without exposing credentials or private prompts.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Total Users", value: totalUsers, icon: Users },
          { label: "Active Trips", value: activeTrips, icon: Activity },
          { label: "Queue / Running", value: `${queuedRuns} / ${activeRuns}`, icon: Cpu },
          { label: "Completed / Failed", value: `${completedRuns} / ${failedRuns}`, icon: CheckCircle2 },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-5">
            <div className="flex items-center justify-between text-muted">
              <span className="font-mono text-[10px] uppercase tracking-[0.08em]">{label}</span>
              <Icon className="h-4 w-4 text-terracotta" />
            </div>
            <p className="mt-2 font-serif text-3xl tabular-nums text-ink">{value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-serif text-xl text-ink">Provider Configuration</h2>
          <ul className="mt-3 divide-y divide-border text-xs">
            {providers.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-semibold text-ink">{p.id}</p>
                  <p className="text-muted">{p.category.replaceAll("_", " ")} · fallback: {p.fallbackMode.replaceAll("_", " ")}</p>
                </div>
                <Badge tone={p.configured ? "teal" : p.commercialApprovalRequired ? "gold" : "warn"}>
                  {p.configured ? "Configured" : p.commercialApprovalRequired ? "Approval req." : "Unconfigured"}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-serif text-xl text-ink">Execution &amp; Cost Summary</h2>
            <dl className="mt-3 grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-sand/60 p-3">
                <dt className="text-muted">Tool calls</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">{usage.calls}</dd>
              </div>
              <div className="rounded-xl bg-sand/60 p-3">
                <dt className="text-muted">Avg duration</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">{Math.round((usage.avgMs || 0) / 1000)}s</dd>
              </div>
              <div className="rounded-xl bg-sand/60 p-3">
                <dt className="text-muted">Est. AI spend</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">${(usage.estCost || 0).toFixed(2)}</dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 font-serif text-xl text-ink">
              <XCircle className="h-4 w-4 text-red-600" /> Recent Run Errors
            </h2>
            {recentErrors.length === 0 ? (
              <p className="mt-2 text-xs text-muted">No failed runs recorded.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {recentErrors.map((e) => (
                  <li key={String(e._id)} className="rounded-lg border border-red-200 bg-red-50/60 p-2.5 text-red-900">
                    {e.errorMessage || "Run failed."}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
