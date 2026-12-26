import type { ItineraryDay } from "@/ai/schemas/plan";

export interface ScheduleConstraint {
  arrivalTime?: string; // Day 1 HH:MM
  departureTime?: string; // Last day HH:MM
  minTravelGapMinutes?: number; // Default 15 when changing locations
  hasChildrenOrElderly?: boolean;
  hasAccessibilityNeeds?: boolean;
  pace?: "relaxed" | "balanced" | "fast-paced";
  openingHours?: Record<string, { open: string; close: string; closedDays?: number[] }>;
}

export interface ScheduleConflict {
  dayNumber: number;
  code:
    | "OVERLAP"
    | "BEFORE_ARRIVAL"
    | "AFTER_DEPARTURE"
    | "MISSING_TRAVEL_BUFFER"
    | "CLOSED_DAY"
    | "AFTER_CLOSING"
    | "NIGHTLIFE_DAYTIME"
    | "LONG_GAP_NO_MEAL";
  itemTitle: string;
  message: string;
  severity: "conflict" | "warning";
}

export interface ItineraryValidationResult {
  valid: boolean;
  warnings: string[];
  conflicts: ScheduleConflict[];
  missingInformation: string[];
  suggestedCorrections: string[];
}

const NIGHTLIFE_RE = /\b(tito'?s|mambo'?s|nightclub|club|bar|pub|lounge|disco|casino)\b/i;

export function parseHHMM(hhmm?: string | null): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function formatHHMM(minutes: number): string {
  const clamped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

function getDayOfWeek(isoDate: string): number | null {
  const d = new Date(`${isoDate}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d.getUTCDay();
}

function isLogistics(title: string, category: string): boolean {
  return (
    category === "hotel" ||
    category === "transfer" ||
    /\b(check[\s‑-]*in|check[\s‑-]*out|airport|railway|station|transfer|return\s+to)\b/i.test(title)
  );
}

/**
 * Deterministic real-world feasibility validator for generated itineraries.
 * AI proposes the schedule; application code validates timing, overlaps, buffers, hours & pacing.
 */
export function validateItinerarySchedule(
  days: ItineraryDay[],
  constraints: ScheduleConstraint = {},
): ItineraryValidationResult {
  const conflicts: ScheduleConflict[] = [];
  const warnings: string[] = [];
  const missingInformation: string[] = [];
  const suggestedCorrections: string[] = [];

  const minGap = constraints.minTravelGapMinutes ?? 15;
  const arrivalMin = parseHHMM(constraints.arrivalTime);
  const departureMin = parseHHMM(constraints.departureTime);
  const hoursMap = constraints.openingHours ?? {};
  const maxStops = constraints.pace === "relaxed" || constraints.hasChildrenOrElderly ? 6 : 9;

  for (let dIdx = 0; dIdx < days.length; dIdx++) {
    const day = days[dIdx]!;
    const isFirst = dIdx === 0;
    const isLast = dIdx === days.length - 1;
    const dow = getDayOfWeek(day.date);

    const sorted = [...day.items].sort(
      (a, b) => (parseHHMM(a.time) ?? 0) - (parseHHMM(b.time) ?? 0),
    );

    if (sorted.length > maxStops) {
      warnings.push(`Day ${day.dayNumber} has ${sorted.length} stops, which may feel rushed${constraints.hasChildrenOrElderly ? " for children/elderly travelers" : ""}.`);
      suggestedCorrections.push(`Consider moving 1–2 optional stops off Day ${day.dayNumber}.`);
    }

    let prevEnd: number | null = null;
    let prevLocation = "";
    let prevTitle = "";
    let lastMealEnd: number | null = null;

    for (const item of sorted) {
      const start = parseHHMM(item.time);
      if (start === null) {
        missingInformation.push(`Day ${day.dayNumber}: "${item.title}" has no valid start time.`);
        continue;
      }
      const end = start + Math.max(15, item.durationMinutes);
      const logistics = isLogistics(item.title, item.category);

      // 1. Arrival boundary check (Day 1)
      if (isFirst && arrivalMin !== null && !logistics && start < arrivalMin) {
        conflicts.push({
          dayNumber: day.dayNumber,
          code: "BEFORE_ARRIVAL",
          itemTitle: item.title,
          message: `"${item.title}" starts at ${item.time}, before arrival at ${constraints.arrivalTime}.`,
          severity: "conflict",
        });
        suggestedCorrections.push(`Shift "${item.title}" after ${formatHHMM(arrivalMin + 60)} or move to Day 2.`);
      }

      // 2. Departure boundary check (Final day)
      if (isLast && departureMin !== null && !logistics && end > departureMin - 45) {
        conflicts.push({
          dayNumber: day.dayNumber,
          code: "AFTER_DEPARTURE",
          itemTitle: item.title,
          message: `"${item.title}" ends at ${formatHHMM(end)}, leaving under 45 min before departure at ${constraints.departureTime}.`,
          severity: "conflict",
        });
        suggestedCorrections.push(`Trim or move "${item.title}" earlier on Day ${day.dayNumber} to preserve departure buffer.`);
      }

      // 3. Overlap & travel buffer checks
      if (prevEnd !== null) {
        if (start < prevEnd) {
          conflicts.push({
            dayNumber: day.dayNumber,
            code: "OVERLAP",
            itemTitle: item.title,
            message: `"${item.title}" (${item.time}) overlaps with "${prevTitle}" ending at ${formatHHMM(prevEnd)}.`,
            severity: "conflict",
          });
          suggestedCorrections.push(`Shift "${item.title}" to start at or after ${formatHHMM(prevEnd + minGap)}.`);
        } else if (
          prevLocation &&
          item.location &&
          prevLocation.toLowerCase() !== item.location.toLowerCase() &&
          start - prevEnd < minGap
        ) {
          conflicts.push({
            dayNumber: day.dayNumber,
            code: "MISSING_TRAVEL_BUFFER",
            itemTitle: item.title,
            message: `Only ${start - prevEnd} min between "${prevTitle}" (${prevLocation}) and "${item.title}" (${item.location}).`,
            severity: "warning",
          });
        }
      }

      // 4. Nightlife daytime guard
      if (!logistics && NIGHTLIFE_RE.test(item.title) && !/resort|hotel/i.test(item.title) && start < 18 * 60 + 30) {
        conflicts.push({
          dayNumber: day.dayNumber,
          code: "NIGHTLIFE_DAYTIME",
          itemTitle: item.title,
          message: `Nightlife venue "${item.title}" is scheduled during daytime (${item.time}).`,
          severity: "conflict",
        });
        suggestedCorrections.push(`Move "${item.title}" to 21:00 or later.`);
      }

      // 5. Verified opening hours & closure check (explicitly flag missing hours!)
      if (item.category === "sightseeing" || item.category === "activity") {
        const key = Object.keys(hoursMap).find((k) => item.title.toLowerCase().includes(k.toLowerCase()));
        if (key) {
          const rule = hoursMap[key]!;
          if (dow !== null && rule.closedDays?.includes(dow)) {
            conflicts.push({
              dayNumber: day.dayNumber,
              code: "CLOSED_DAY",
              itemTitle: item.title,
              message: `"${item.title}" is normally closed on this day of the week (${day.date}).`,
              severity: "conflict",
            });
            suggestedCorrections.push(`Swap "${item.title}" to a different day when it is open.`);
          } else {
            const openMin = parseHHMM(rule.open);
            const closeMin = parseHHMM(rule.close);
            if ((openMin !== null && start < openMin) || (closeMin !== null && end > closeMin)) {
              conflicts.push({
                dayNumber: day.dayNumber,
                code: "AFTER_CLOSING",
                itemTitle: item.title,
                message: `"${item.title}" (${item.time}–${formatHHMM(end)}) falls outside hours ${rule.open}–${rule.close}.`,
                severity: "conflict",
              });
            }
          }
        } else if (!/beach|market|walk|viewpoint|promenade/i.test(item.title)) {
          missingInformation.push(`Opening hours for "${item.title}" (Day ${day.dayNumber}) require confirmation.`);
        }
      }

      // 6. Meal-break spacing
      if (item.category === "meal") lastMealEnd = end;
      else if (lastMealEnd !== null && start - lastMealEnd > 390 && !logistics) {
        conflicts.push({
          dayNumber: day.dayNumber,
          code: "LONG_GAP_NO_MEAL",
          itemTitle: item.title,
          message: `More than 6.5 hours without a scheduled meal before "${item.title}".`,
          severity: "warning",
        });
      }

      prevEnd = end;
      prevLocation = item.location ?? "";
      prevTitle = item.title;
    }

    if (constraints.hasAccessibilityNeeds) {
      warnings.push(`Day ${day.dayNumber}: confirm step-free access and pickup points for accessibility needs.`);
    }
  }

  const hardConflicts = conflicts.filter((c) => c.severity === "conflict");
  return {
    valid: hardConflicts.length === 0,
    warnings: Array.from(new Set(warnings)),
    conflicts,
    missingInformation: Array.from(new Set(missingInformation)).slice(0, 12),
    suggestedCorrections: Array.from(new Set(suggestedCorrections)).slice(0, 10),
  };
}

/**
 * Bounded deterministic repair resolving overlaps and missing travel buffers without inventing hours.
 * Returns repaired days plus final validation report so unresolved conflicts remain visible honestly.
 */
export function repairScheduleConflicts(
  days: ItineraryDay[],
  constraints: ScheduleConstraint = {},
  maxPasses = 2,
): { days: ItineraryDay[]; validation: ItineraryValidationResult } {
  const minGap = constraints.minTravelGapMinutes ?? 15;
  let working = days.map((d) => ({ ...d, items: d.items.map((it) => ({ ...it })) }));

  for (let pass = 0; pass < maxPasses; pass++) {
    working = working.map((day, dIdx) => {
      const arrivalFloor = dIdx === 0 ? parseHHMM(constraints.arrivalTime) : null;
      const sorted = [...day.items].sort((a, b) => (parseHHMM(a.time) ?? 0) - (parseHHMM(b.time) ?? 0));
      let cursor: number | null = arrivalFloor;

      const fixed = sorted.map((item) => {
        const start = parseHHMM(item.time) ?? 9 * 60;
        let nextStart = start;
        if (cursor !== null && nextStart < cursor) {
          nextStart = cursor;
        }
        if (
          !isLogistics(item.title, item.category) &&
          NIGHTLIFE_RE.test(item.title) &&
          !/resort|hotel/i.test(item.title) &&
          nextStart < 21 * 60
        ) {
          nextStart = 21 * 60;
        }
        const dur = Math.max(15, item.durationMinutes);
        cursor = nextStart + dur + minGap;
        return { ...item, time: formatHHMM(nextStart) };
      });
      return { ...day, items: fixed };
    });
  }

  return { days: working, validation: validateItinerarySchedule(working, constraints) };
}
