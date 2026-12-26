import type { ItineraryDay, TravelPlanV1 } from "@/ai/schemas/plan";
import { formatHHMM, parseHHMM } from "./itinerary-validator";

export type DisruptionType =
  | "flight_delayed"
  | "rain_disruption"
  | "skip_activity"
  | "slower_pace"
  | "extend_trip";

export interface ReplanChange {
  dayNumber: number;
  title: string;
  originalTime: string;
  proposedTime: string;
  note: string;
}

export interface ReplanProposalDraft {
  trigger: DisruptionType;
  summary: string;
  affectedDays: number[];
  unaffectedDays: number[];
  changes: ReplanChange[];
  reservationImpacts: string[];
  costDelta: number;
  travelMinutesDelta: number;
  proposedPlan: TravelPlanV1;
}

const OUTDOOR_RE = /\b(beach|fort|park|garden|trek|waterfall|flea\s+market|boat|cruise|island|cliff|walk)\b/i;

/**
 * Dependency-aware disruption replanner.
 * Modifies ONLY affected days while preserving unaffected days and confirmed reservations untouched.
 */
export function buildReplanProposal(params: {
  plan: TravelPlanV1;
  trigger: DisruptionType;
  delayHours?: number;
  targetDay?: number;
  skipTitle?: string;
  reservations?: Array<{ title: string; kind: string; status: string; checkInOrStart?: string }>;
}): ReplanProposalDraft {
  const { plan, trigger } = params;
  const days: ItineraryDay[] = plan.dailyItinerary.map((d) => ({
    ...d,
    items: d.items.map((it) => ({ ...it })),
  }));
  const changes: ReplanChange[] = [];
  const affectedSet = new Set<number>();
  const reservationImpacts: string[] = [];
  let costDelta = 0;
  let travelMinutesDelta = 0;
  let summary = "";

  const confirmedRes = (params.reservations ?? []).filter((r) => r.status === "booking_confirmed");

  if (trigger === "flight_delayed") {
    const delayHrs = Math.max(1, Math.min(8, Math.round(params.delayHours ?? 3)));
    const delayMin = delayHrs * 60;
    const day1 = days[0];
    if (day1) {
      affectedSet.add(day1.dayNumber);
      const overflowToDay2: ItineraryDay["items"] = [];
      const keptDay1: ItineraryDay["items"] = [];

      for (const item of day1.items) {
        const start = parseHHMM(item.time) ?? 10 * 60;
        const shifted = start + delayMin;
        if (item.category === "sightseeing" && shifted >= 18 * 60 + 30 && days[1]) {
          overflowToDay2.push({ ...item, time: "10:00", notes: `${item.notes} (Moved from Day 1 due to delay.)` });
          changes.push({ dayNumber: 1, title: item.title, originalTime: item.time, proposedTime: "Day 2 · 10:00", note: "Shifted to avoid rushing after late arrival." });
          affectedSet.add(days[1].dayNumber);
        } else {
          const prop = formatHHMM(shifted);
          keptDay1.push({ ...item, time: prop });
          changes.push({ dayNumber: 1, title: item.title, originalTime: item.time, proposedTime: prop, note: `Delayed +${delayHrs}h` });
        }
      }
      day1.items = keptDay1;
      if (overflowToDay2.length && days[1]) {
        days[1].items = [...overflowToDay2, ...days[1].items];
      }
      for (const r of confirmedRes) {
        if (r.kind === "hotel" || r.kind === "flight" || r.kind === "train") {
          reservationImpacts.push(`Notify ${r.title} about your +${delayHrs}h late arrival so your reservation stays held.`);
        }
      }
      summary = `Shifted Day 1 schedule by +${delayHrs} hour(s)${overflowToDay2.length ? ` and moved ${overflowToDay2.length} daytime sight(s) to Day 2` : ""}.`;
    }
  } else if (trigger === "rain_disruption") {
    const dayNum = Math.min(days.length, Math.max(1, params.targetDay ?? 1));
    const target = days.find((d) => d.dayNumber === dayNum) ?? days[0];
    if (target) {
      affectedSet.add(target.dayNumber);
      target.items = target.items.map((item) => {
        if ((item.category === "sightseeing" || item.category === "activity") && OUTDOOR_RE.test(item.title)) {
          changes.push({
            dayNumber: target.dayNumber,
            title: `${item.title} → Indoor alternative`,
            originalTime: item.time,
            proposedTime: item.time,
            note: "Swapped outdoor stop for museum, café, spa, or covered market due to rain.",
          });
          return {
            ...item,
            title: `Indoor alternative: Café / Museum / Shopping near ${item.location || target.city}`,
            notes: `Rain backup replacing ${item.title}. Check local indoor galleries, wellness spas, or covered spice markets.`,
          };
        }
        return item;
      });
      summary = `Prepared indoor rain-safe replacements for Day ${target.dayNumber} only (${changes.length} stop(s) adjusted).`;
    }
  } else if (trigger === "skip_activity" && params.skipTitle) {
    const needle = params.skipTitle.toLowerCase();
    for (const day of days) {
      const before = day.items.length;
      const kept = day.items.filter((it) => !it.title.toLowerCase().includes(needle));
      if (kept.length !== before && kept.length >= 1) {
        affectedSet.add(day.dayNumber);
        changes.push({ dayNumber: day.dayNumber, title: params.skipTitle, originalTime: "Scheduled", proposedTime: "Removed", note: "Removed per your request — enjoy extra buffer time." });
        day.items = kept;
        travelMinutesDelta -= 20;
      }
    }
    summary = `Removed "${params.skipTitle}" and freed extra rest time.`;
  } else if (trigger === "slower_pace") {
    for (const day of days) {
      if (day.items.length > 5) {
        const removableIdx = day.items.findIndex((it) => it.category === "activity" && !/night|bar|club|tito/i.test(it.title));
        if (removableIdx >= 0) {
          const [removed] = day.items.splice(removableIdx, 1);
          affectedSet.add(day.dayNumber);
          changes.push({ dayNumber: day.dayNumber, title: removed!.title, originalTime: removed!.time, proposedTime: "Trimmed", note: "Removed to create a calmer, slower pace." });
          travelMinutesDelta -= 25;
        }
      }
    }
    summary = `Slowed daily pacing across ${affectedSet.size} day(s) for extra downtime.`;
  } else if (trigger === "extend_trip") {
    const last = days[days.length - 1];
    if (last) {
      const nextDate = new Date(`${last.date}T00:00:00Z`);
      nextDate.setUTCDate(nextDate.getUTCDate() + 1);
      const iso = Number.isNaN(nextDate.getTime()) ? last.date : nextDate.toISOString().slice(0, 10);
      const extraDay: ItineraryDay = {
        dayNumber: days.length + 1,
        date: iso,
        title: `Bonus Leisure Day in ${last.city}`,
        city: last.city,
        dailyEstimatedCost: Math.round(plan.budget.estimatedTotal / Math.max(1, days.length)),
        items: [
          { time: "09:00", title: `Leisurely breakfast & local café in ${last.city}`, category: "meal", location: last.city, durationMinutes: 75, estimatedCost: 0, currency: plan.budget.currency, notes: "Flexible bonus morning.", verificationStatus: "estimated" },
          { time: "11:00", title: `Explore hidden neighborhood / souvenirs in ${last.city}`, category: "sightseeing", location: last.city, durationMinutes: 120, estimatedCost: 0, currency: plan.budget.currency, notes: "Unrushed bonus exploration day.", verificationStatus: "estimated" },
          { time: "19:00", title: "Farewell dinner", category: "meal", location: last.city, durationMinutes: 90, estimatedCost: 0, currency: plan.budget.currency, notes: "Wrap up your extended trip.", verificationStatus: "estimated" },
        ],
      };
      costDelta = extraDay.dailyEstimatedCost;
      days.push(extraDay);
      affectedSet.add(extraDay.dayNumber);
      changes.push({ dayNumber: extraDay.dayNumber, title: extraDay.title, originalTime: "—", proposedTime: iso, note: `Added bonus day (+est. ${plan.budget.currency} ${costDelta.toLocaleString()}).` });
      reservationImpacts.push("Extend hotel check-out and shift return flight/train date by +1 day before approving.");
      summary = `Added Day ${extraDay.dayNumber} (${iso}) in ${last.city} (+est. ${plan.budget.currency} ${costDelta.toLocaleString()}).`;
    }
  }

  const allDayNums = days.map((d) => d.dayNumber);
  const affectedDays = allDayNums.filter((n) => affectedSet.has(n));
  const unaffectedDays = allDayNums.filter((n) => !affectedSet.has(n));

  const nextTotal = Math.max(0, plan.budget.estimatedTotal + costDelta);
  const proposedPlan: TravelPlanV1 = {
    ...plan,
    preferences: { ...plan.preferences, totalDays: days.length },
    budget: { ...plan.budget, estimatedTotal: nextTotal },
    dailyItinerary: days,
  };

  return {
    trigger,
    summary: summary || "No schedule changes needed.",
    affectedDays,
    unaffectedDays,
    changes,
    reservationImpacts,
    costDelta,
    travelMinutesDelta,
    proposedPlan,
  };
}
