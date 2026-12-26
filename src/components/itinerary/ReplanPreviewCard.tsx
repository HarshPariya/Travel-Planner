"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight, CalendarPlus, CloudRain, Clock, Gauge, Loader2, Check, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/utils/format";

export interface ReplanChangeRow {
  dayNumber: number;
  title: string;
  originalTime: string;
  proposedTime: string;
  note: string;
}

export interface ReplanProposalRow {
  _id: string;
  trigger: "flight_delayed" | "rain_disruption" | "skip_activity" | "slower_pace" | "extend_trip";
  summary: string;
  affectedDays: number[];
  unaffectedDays: number[];
  changes: ReplanChangeRow[];
  reservationImpacts: string[];
  costDelta: number;
  travelMinutesDelta: number;
  status: string;
}

const QUICK_SCENARIOS = [
  { id: "flight_delayed" as const, label: "Arrival delayed 3h", icon: Clock, payload: { trigger: "flight_delayed", delayHours: 3 } },
  { id: "rain_disruption" as const, label: "Rain today", icon: CloudRain, payload: { trigger: "rain_disruption", targetDay: 1 } },
  { id: "slower_pace" as const, label: "Slower pace", icon: Gauge, payload: { trigger: "slower_pace" } },
  { id: "extend_trip" as const, label: "Extend +1 day", icon: CalendarPlus, payload: { trigger: "extend_trip" } },
];

export function ReplanPreviewCard({
  tripId,
  currency,
  initialProposals,
  onApproved,
}: {
  tripId: string;
  currency: string;
  initialProposals: ReplanProposalRow[];
  onApproved: () => void;
}) {
  const [proposal, setProposal] = useState<ReplanProposalRow | null>(initialProposals[0] ?? null);
  const [loadingTrigger, setLoadingTrigger] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<"approve" | "reject" | null>(null);

  async function proposeScenario(scenario: (typeof QUICK_SCENARIOS)[number]) {
    setLoadingTrigger(scenario.id);
    try {
      const res = await fetch(`/api/trips/${tripId}/replan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scenario.payload),
      });
      const json = (await res.json().catch(() => ({}))) as { proposal?: ReplanProposalRow; error?: string };
      if (!res.ok || !json.proposal) throw new Error(json.error || "Could not prepare adjustment preview.");
      setProposal({ ...json.proposal, _id: String(json.proposal._id) });
      toast.info("Review the proposed changes below before approving.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not prepare adjustment.");
    } finally {
      setLoadingTrigger(null);
    }
  }

  async function decide(decision: "approve" | "reject") {
    if (!proposal) return;
    setDeciding(decision);
    try {
      const res = await fetch(`/api/trips/${tripId}/replan`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposalId: proposal._id, decision }),
      });
      const json = (await res.json().catch(() => ({}))) as { version?: number; error?: string };
      if (!res.ok) throw new Error(json.error || "Could not process decision.");
      if (decision === "approve") {
        toast.success(`Approved & saved as version v${json.version ?? "new"}.`);
        setProposal(null);
        onApproved();
      } else {
        toast.success("Proposal discarded. Your original itinerary is unchanged.");
        setProposal(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save decision.");
    } finally {
      setDeciding(null);
    }
  }

  return (
    <Card className="space-y-4 p-5">
      <div>
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-terracotta">
          Smart Re-planning
        </p>
        <h3 className="mt-0.5 font-serif text-xl text-ink">Handle Travel Disruptions</h3>
        <p className="mt-1 text-xs text-muted">
          Adjust only affected days without rebuilding your entire trip. Every update shows a side-by-side preview
          and waits for your approval before saving a new version.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_SCENARIOS.map((sc) => {
          const Icon = sc.icon;
          const busy = loadingTrigger === sc.id;
          return (
            <button
              key={sc.id}
              type="button"
              disabled={loadingTrigger !== null || deciding !== null}
              onClick={() => proposeScenario(sc)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-canvas px-3.5 text-xs font-medium text-ink transition-colors hover:border-terracotta hover:bg-sand/70 disabled:opacity-50"
            >
              {busy ? <Loader2 className="spinner-always h-3.5 w-3.5 text-terracotta" /> : <Icon className="h-3.5 w-3.5 text-terracotta" />}
              {sc.label}
            </button>
          );
        })}
      </div>

      {proposal && (
        <div className="space-y-3.5 rounded-2xl border border-terracotta/30 bg-sand/45 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="gold">Preview awaiting approval</Badge>
                {proposal.affectedDays.length > 0 && (
                  <Badge tone="warn">Affects Day {proposal.affectedDays.join(", ")}</Badge>
                )}
                {proposal.unaffectedDays.length > 0 && (
                  <Badge tone="teal">Unchanged: Day {proposal.unaffectedDays.join(", ")}</Badge>
                )}
              </div>
              <p className="mt-1.5 text-sm font-semibold text-ink">{proposal.summary}</p>
              {(proposal.costDelta !== 0 || proposal.travelMinutesDelta !== 0) && (
                <p className="mt-0.5 text-xs text-muted">
                  {proposal.costDelta !== 0
                    ? `Est. cost change: ${proposal.costDelta > 0 ? "+" : ""}${formatMoney(proposal.costDelta, currency)}`
                    : ""}
                  {proposal.costDelta !== 0 && proposal.travelMinutesDelta !== 0 ? " · " : ""}
                  {proposal.travelMinutesDelta !== 0
                    ? `Est. travel time: ${proposal.travelMinutesDelta > 0 ? "+" : ""}${proposal.travelMinutesDelta} min`
                    : ""}
                </p>
              )}
            </div>
          </div>

          {proposal.changes.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-border bg-surface">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-canvas/70 text-[10px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-3 py-2">Day &amp; Stop</th>
                    <th className="px-3 py-2">Original</th>
                    <th className="px-3 py-2">Proposed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {proposal.changes.map((c, idx) => (
                    <tr key={`${c.dayNumber}-${idx}`}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-ink">Day {c.dayNumber} · {c.title}</p>
                        <p className="text-[11px] text-muted">{c.note}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-muted">{c.originalTime}</td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-terracotta">
                        <span className="inline-flex items-center gap-1">
                          <ArrowRight className="h-3 w-3" /> {c.proposedTime}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {proposal.reservationImpacts.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-[#edd0a8] bg-[#fdf3e7] p-3 text-xs text-[#6f3f12]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8a4f16]" />
              <ul className="space-y-1">
                {proposal.reservationImpacts.map((imp) => (
                  <li key={imp}>{imp}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => decide("reject")} disabled={deciding !== null}>
              <X className="h-3.5 w-3.5" /> Discard
            </Button>
            <Button variant="teal" size="sm" onClick={() => decide("approve")} disabled={deciding !== null}>
              {deciding === "approve" ? (
                <Loader2 className="spinner-always h-3.5 w-3.5" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              Approve proposed changes
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
