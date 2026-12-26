"use client";

import { useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import type { BudgetBreakdown } from "@/ai/schemas/plan";
import { Button, Card, Input, Label, Select, VerificationBadge } from "@/components/ui/primitives";
import { calculateBudgetLedger } from "@/lib/travel/budget-math";
import { formatMoney } from "@/lib/utils/format";

export function BudgetPanel({
  tripId,
  budget,
  travelersTotal = 1,
  totalDays = 1,
  reservations = [],
  onUpdated,
}: {
  tripId: string;
  budget: BudgetBreakdown;
  travelersTotal?: number;
  totalDays?: number;
  reservations?: Array<{ amountPaid: number; currency: string; status: string }>;
  onUpdated: () => void;
}) {
  const safeTravelers = Math.max(1, travelersTotal);
  const [amount, setAmount] = useState(String(budget.targetBudget ?? budget.estimatedTotal));
  const [currency, setCurrency] = useState(budget.currency);
  const [tier, setTier] = useState("mid-range");
  const [saving, setSaving] = useState(false);

  const balanced = budget.options.find((o) => o.tier === "balanced") ?? budget.options[0];
  const ledger = calculateBudgetLedger({
    currency: budget.currency,
    travelersTotal: safeTravelers,
    totalDays,
    transportation: balanced?.transportation ?? 0,
    accommodation: balanced?.accommodation ?? 0,
    food: balanced?.food ?? 0,
    activities: balanced?.activities ?? 0,
    localTravel: balanced?.localTravel ?? 0,
    taxesAndFees: balanced?.taxesAndFees ?? 0,
    paidReservations: reservations,
    targetBudget: budget.targetBudget,
  });

  const chartData = budget.options.map((opt) => ({
    name: opt.tier.charAt(0).toUpperCase() + opt.tier.slice(1),
    total: opt.total,
  }));

  async function updateBudget(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) return toast.error("Enter a valid positive budget amount.");
    setSaving(true);
    try {
      const res = await fetch(`/api/trips/${tripId}/budget`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ budgetAmount: numeric, currency, budgetTier: tier }),
      });
      if (!res.ok) throw new Error();
      toast.success("Budget updated and saved as a new itinerary version.");
      onUpdated();
    } catch {
      toast.error("Could not update budget.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Deterministic Spend Ledger — keeps full trip cost separate from already-paid reservations */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Full Trip Cost</p>
          <p className="mt-1 font-serif text-2xl tabular-nums text-ink">
            {formatMoney(ledger.totalTripCost, ledger.currency)}
          </p>
          <p className="text-[11px] text-muted">Includes 5% buffer ({formatMoney(ledger.emergencyBuffer, ledger.currency)})</p>
        </Card>
        <Card className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-sage">Already Paid</p>
          <p className="mt-1 font-serif text-2xl tabular-nums text-sage">
            {formatMoney(ledger.userPaidTotal, ledger.currency)}
          </p>
          <p className="text-[11px] text-muted">From confirmed reservations</p>
        </Card>
        <Card className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-terracotta">Remaining to Spend</p>
          <p className="mt-1 font-serif text-2xl tabular-nums text-ink">
            {formatMoney(ledger.remainingUnpaidCost, ledger.currency)}
          </p>
          <p className="text-[11px] text-muted">Unpaid balance estimate</p>
        </Card>
        <Card className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">Per Person / Day</p>
          <p className="mt-1 font-serif text-2xl tabular-nums text-ink">
            {formatMoney(ledger.perPersonTotal, ledger.currency)}
          </p>
          <p className="text-[11px] text-muted">{formatMoney(ledger.perDayTotal, ledger.currency)} per day total</p>
        </Card>
      </div>
      {ledger.explanation && (
        <Card className="border-[#edd0a8] bg-[#fdf3e7] px-4 py-3 text-xs text-[#6f3f12]">
          {ledger.explanation}
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {budget.options.map((opt) => {
          const perPerson = Math.round(opt.total / safeTravelers);
          return (
            <Card key={opt.tier} className={`p-5 ${opt.tier === "balanced" ? "border-terracotta ring-1 ring-terracotta/25" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-terracotta">{opt.tier}</p>
                <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-muted">
                  All {safeTravelers} traveler{safeTravelers > 1 ? "s" : ""}
                </span>
              </div>
              <p className="mt-1.5 font-serif text-3xl tabular-nums text-ink">{formatMoney(opt.total, opt.currency)}</p>
              <p className="mt-0.5 text-xs font-medium text-sage">
                {safeTravelers > 1
                  ? `≈ ${formatMoney(perPerson, opt.currency)} per person`
                  : "Per person total"}
              </p>
              <p className="mt-1.5 text-xs text-muted">{opt.summary}</p>
            <dl className="mt-4 space-y-1.5 border-t border-border pt-3 text-xs">
              <div className="flex justify-between"><dt className="text-muted">Transport</dt><dd className="tabular-nums font-medium">{formatMoney(opt.transportation, opt.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Accommodation</dt><dd className="tabular-nums font-medium">{formatMoney(opt.accommodation, opt.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Food</dt><dd className="tabular-nums font-medium">{formatMoney(opt.food, opt.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Activities</dt><dd className="tabular-nums font-medium">{formatMoney(opt.activities, opt.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Local travel</dt><dd className="tabular-nums font-medium">{formatMoney(opt.localTravel, opt.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Taxes & fees</dt><dd className="tabular-nums font-medium">{formatMoney(opt.taxesAndFees, opt.currency)}</dd></div>
            </dl>
          </Card>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-navy">Tier Comparison</h3>
            <VerificationBadge status={budget.verificationStatus} />
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="total" fill="#C45D3A" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 text-xs text-muted">{budget.note}</p>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-navy">Adjust Budget (keeps previous version)</h3>
          {budget.remainingBudget !== null && (
            <p className={`mt-1 text-xs font-medium ${budget.withinBudget ? "text-teal" : "text-red-600"}`}>
              {budget.withinBudget
                ? `Remaining buffer: ${formatMoney(budget.remainingBudget, budget.currency)}`
                : `Over target by ${formatMoney(Math.abs(budget.remainingBudget), budget.currency)}`}
            </p>
          )}
          <form onSubmit={updateBudget} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="adj-amount">New target budget</Label>
                <Input id="adj-amount" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="adj-curr">Currency</Label>
                <Select id="adj-curr" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {["USD", "EUR", "GBP", "INR", "JPY", "AUD", "CAD", "SGD", "AED"].map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="adj-tier">Target tier</Label>
              <Select id="adj-tier" value={tier} onChange={(e) => setTier(e.target.value)}>
                <option value="economy">Economy</option>
                <option value="low-budget">Low budget</option>
                <option value="mid-range">Mid-range</option>
                <option value="premium">Premium</option>
                <option value="luxury">Luxury</option>
                <option value="ultra-luxury">Ultra-luxury</option>
              </Select>
            </div>
            <Button type="submit" variant="teal" disabled={saving}>{saving ? "Recalculating…" : "Recalculate Budget"}</Button>
          </form>
          {budget.alternatives.length > 0 && (
            <ul className="mt-4 list-disc space-y-1 pl-4 text-xs text-muted">
              {budget.alternatives.map((a) => <li key={a}>{a}</li>)}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
