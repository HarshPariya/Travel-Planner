export interface BudgetLedgerInput {
  currency: string;
  travelersTotal: number;
  totalDays: number;
  transportation: number;
  accommodation: number;
  food: number;
  activities: number;
  localTravel: number;
  taxesAndFees: number;
  miscellaneous?: number;
  emergencyBufferPct?: number; // Default 0.05 (5%)
  providerQuotedTotal?: number;
  paidReservations: Array<{ amountPaid: number; currency: string; status: string }>;
  targetBudget?: number | null;
}

export interface BudgetLedgerResult {
  currency: string;
  subtotal: number;
  miscellaneous: number;
  emergencyBuffer: number;
  /** FULL trip cost including already-paid reservations (never hides sunk spend). */
  totalTripCost: number;
  providerQuotedTotal: number;
  /** Confirmed or user-reported paid reservations in matching currency. */
  userPaidTotal: number;
  /** Remaining amount still left to spend. */
  remainingUnpaidCost: number;
  perPersonTotal: number;
  perDayTotal: number;
  targetBudget: number | null;
  varianceFromTarget: number | null;
  withinTarget: boolean | null;
  explanation: string | null;
}

/**
 * Deterministic budget arithmetic engine separating total trip cost, already-paid bookings,
 * remaining unpaid expenses, miscellaneous, and emergency buffer without double-counting.
 */
export function calculateBudgetLedger(input: BudgetLedgerInput): BudgetLedgerResult {
  const travelers = Math.max(1, Math.round(input.travelersTotal));
  const days = Math.max(1, Math.round(input.totalDays));
  const misc = Math.max(0, Math.round(input.miscellaneous ?? Math.round((input.food + input.activities) * 0.05)));
  const subtotal =
    Math.max(0, Math.round(input.transportation)) +
    Math.max(0, Math.round(input.accommodation)) +
    Math.max(0, Math.round(input.food)) +
    Math.max(0, Math.round(input.activities)) +
    Math.max(0, Math.round(input.localTravel)) +
    Math.max(0, Math.round(input.taxesAndFees)) +
    misc;

  const bufferPct = input.emergencyBufferPct ?? 0.05;
  const emergencyBuffer = Math.max(0, Math.round(subtotal * Math.max(0, Math.min(0.25, bufferPct))));
  const totalTripCost = subtotal + emergencyBuffer;

  const userPaidTotal = Math.round(
    input.paidReservations
      .filter((r) => r.status === "booking_confirmed" && r.currency === input.currency && r.amountPaid > 0)
      .reduce((sum, r) => sum + r.amountPaid, 0),
  );

  // Never double-count: if user already paid >= subtotal, total reflects actual spend committed
  const effectiveTotal = Math.max(totalTripCost, userPaidTotal);
  const remainingUnpaidCost = Math.max(0, effectiveTotal - userPaidTotal);
  const target = typeof input.targetBudget === "number" && input.targetBudget > 0 ? Math.round(input.targetBudget) : null;
  const variance = target !== null ? target - effectiveTotal : null;
  const withinTarget = variance !== null ? variance >= 0 : null;

  let explanation: string | null = null;
  if (withinTarget === false && target !== null) {
    explanation = `Total trip estimate (${input.currency} ${effectiveTotal.toLocaleString()}) exceeds target (${input.currency} ${target.toLocaleString()}) by ${input.currency} ${Math.abs(variance!).toLocaleString()}. Reducing room category, shifting to rail/bus, or shortening 1 night lowers cost without fabricating discounts.`;
  }

  return {
    currency: input.currency,
    subtotal,
    miscellaneous: misc,
    emergencyBuffer,
    totalTripCost: effectiveTotal,
    providerQuotedTotal: Math.max(0, Math.round(input.providerQuotedTotal ?? 0)),
    userPaidTotal,
    remainingUnpaidCost,
    perPersonTotal: Math.round(effectiveTotal / travelers),
    perDayTotal: Math.round(effectiveTotal / days),
    targetBudget: target,
    varianceFromTarget: variance,
    withinTarget,
    explanation,
  };
}

export function computeHotelTradeOff(params: {
  currentStayTotal: number;
  alternativeStayTotal: number;
  currentLabel: string;
  alternativeLabel: string;
  currency: string;
}): string | null {
  const diff = Math.round(params.currentStayTotal - params.alternativeStayTotal);
  if (diff <= 0) return null;
  return `Switching from ${params.currentLabel} to ${params.alternativeLabel} reduces estimated stay cost by ${params.currency} ${diff.toLocaleString()}.`;
}
