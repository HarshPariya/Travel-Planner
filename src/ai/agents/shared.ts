import { EXECUTION_LIMITS, type AgentName } from "@/ai/guardrails/guard";
import type { ToolContext } from "@/ai/tools";
import type { ItineraryDay, RequirementsData, SourceRef } from "@/ai/schemas/plan";
import { cleanHotelName, titleCasePlace } from "@/lib/utils/format";

export function toolCtx(agent: AgentName): ToolContext {
  return { agent, callsMade: { count: 0 }, maxCalls: EXECUTION_LIMITS.maxToolCallsPerAgent };
}

export function nowIso() {
  return new Date().toISOString();
}

const PLACE_TYPOS: Record<string, string> = {
  kerela: "Kerala",
  ahemdabad: "Ahmedabad",
  ahmedbad: "Ahmedabad",
  banglore: "Bengaluru",
  bengalor: "Bengaluru",
  jaipure: "Jaipur",
  varansi: "Varanasi",
  mumnai: "Mumbai",
  hydrabad: "Hyderabad",
  chenai: "Chennai",
  kolkatta: "Kolkata",
  rishiksh: "Rishikesh",
  udaipure: "Udaipur",
  manalli: "Manali",
  delih: "Delhi",
};

export function normalizePlaceName(raw: string): string {
  const clean = titleCasePlace(raw.trim());
  const fixed = PLACE_TYPOS[clean.toLowerCase()];
  return fixed ?? clean;
}

export const TOURIST_HUB_RE = /\b(goa|udaipur|jaipur|shimla|manali|munnar|kerala|alleppey|kovalam|varkala|leh|ladakh|andaman|darjeeling|ooty|gokarna|coorg|mussoorie|nainital|rishikesh)\b/i;

export function routeTransportTip(origin: string, dest: string, mode: string): string {
  const pair = `${origin} ${dest}`.toLowerCase();
  if (mode === "train" && pair.includes("goa")) {
    return "Konkan Railway corridor — check trains to Madgaon (MAO) or Thivim (THVM) for North Goa; book 30–60 days ahead.";
  }
  if (mode === "flight" && pair.includes("goa")) {
    return "Fly into Mopa (GOX, North Goa) or Dabolim (GOI, South/Central Goa).";
  }
  if (mode === "train" && pair.includes("kerala")) {
    return "Major rail gateways: Ernakulam (ERS/ERN) for Kochi/Munnar, Kottayam (KTYM) for Alleppey/Thekkady, or TVC for Kovalam.";
  }
  if (mode === "bus") {
    return "Prefer overnight AC sleeper buses to save a hotel night and arrive fresh in the morning.";
  }
  if (mode === "car" || mode === "rental") {
    return "Estimate includes highway fuel & tolls; add local parking and split across travelers.";
  }
  return "Open link to check live schedules, seat availability & exact fare before paying.";
}

export function formatCleanCarrierLabel(mode: string, travelClass: string, domesticIndia: boolean): string {
  const isTrainClass = travelClass.startsWith("train-");
  const cls = travelClass.replace(/^train-/, "").replace(/-/g, " ");
  if (mode === "flight") {
    const flightClass = isTrainClass ? "Economy" : cls.replace(/\b\w/g, (c) => c.toUpperCase());
    return `${flightClass} Flight`;
  }
  if (mode === "train") {
    if (domesticIndia) {
      if (travelClass === "train-chair-car") return "Express Rail · AC Chair Car";
      return "Express Rail · AC 3-Tier / Sleeper";
    }
    return `Intercity Rail · ${cls.replace(/\b\w/g, (c) => c.toUpperCase())}`;
  }
  if (mode === "bus") return domesticIndia ? "AC Sleeper / Volvo Coach" : "Intercity Coach";
  if (mode === "taxi") return "Private Outstation Cab";
  if (mode === "rental") return "Self-Drive Rental";
  if (mode === "car") return "Personal Car (Fuel & Tolls)";
  if (mode === "public-transit") return "Regional Transit";
  return "Walking Route";
}

type VenueSlot = "nightlife" | "sunset" | "morning" | "afternoon" | "dining";

const NIGHTLIFE_RE = /\b(tito'?s|mambo'?s|club|nightclub|bar|pub|lounge|disco|casino|curlies|shiva valley|dj|party|nightlife|night\s+market|lpk|chronicle|hilltop|sinq\s+(?:nightclub|club|lounge)|hammerzz|badem|soho|brewery|taproom)\b/i;
const SUNSET_RE = /\b(sunset|thalassa|chapora|vagator|arambol|mandovi|cruise|river\s+cruise|aarti|ghat|marine\s+drive|viewpoint|promenade|shack|twilight|dona\s+paula|rock\s+beach|fort\s+aguada\s+sunset)\b/i;
const MORNING_RE = /\b(fort|temple|church|basilica|cathedral|palace|museum|sanctuary|wildlife|waterfall|spice|plantation|tea\s+garden|trek|park|garden|heritage|old\s+goa|monastery|cave|sunrise|ashram|dam|lake)\b/i;

export function classifyVenueSlot(name: string, desc = ""): VenueSlot {
  const txt = `${name} ${desc}`;
  if (NIGHTLIFE_RE.test(txt)) return "nightlife";
  if (SUNSET_RE.test(txt)) return "sunset";
  if (MORNING_RE.test(txt)) return "morning";
  return "afternoon";
}

export function smartVenueNote(name: string, dest: string, fallbackDesc?: string): string {
  const clean = (fallbackDesc ?? "").trim();
  if (clean && !/^requested must-visit spot\.?$/i.test(clean)) return clean;
  const slot = classifyVenueSlot(name);
  if (slot === "nightlife") {
    return `Popular nightlife spot in ${dest} — best visited after 9:30 PM. Check entry policy, dress code & cover charge before going.`;
  }
  if (slot === "sunset") {
    return `Top sunset & evening venue in ${dest} — arrive 45–60 minutes before dusk for best seating and views.`;
  }
  if (slot === "morning") {
    return `Best visited in the cooler morning hours in ${dest}; check ticket timings and allow modest attire for heritage/religious sites.`;
  }
  return `Key highlight in ${dest} — ideal for afternoon exploration, local browsing, or relaxed breaks.`;
}

export function timeToMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm ?? "").trim());
  if (!m) return 12 * 60;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function minutesToHHMM(min: number): string {
  const wrapped = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

/**
 * Post-generation semantic scheduler & sanity repair:
 * - Guarantees clubs/bars/pubs (like Tito's Bar) are ALWAYS scheduled at night (20:30–23:30), NEVER morning/noon!
 * - Ensures every day has realistic morning-to-night flow ending back at the hotel.
 */
export function repairItineraryTimeSlots(
  days: ItineraryDay[],
  req: RequirementsData,
  primaryHotel: string,
): ItineraryDay[] {
  const dest = req.destinations[0] ?? "your destination";
  const safeHotel = cleanHotelName(primaryHotel) || `${dest} stay`;
  return days.map((day, idx) => {
    const isLast = idx === days.length - 1 && days.length > 1;
    const fixedItems = day.items.map((item) => {
      const isLogistics =
        item.category === "hotel" ||
        item.category === "transfer" ||
        /\b(check[\s‑-]*in|check[\s‑-]*out|transfer\s+to|return\s+to|back\s+to|airport|railway\s+station)\b/i.test(
          item.title,
        );
      if (isLogistics) return item;

      const slot = classifyVenueSlot(item.title, item.notes);
      const mins = timeToMinutes(item.time);
      // Force nightlife venues strictly to night (21:00+)
      if (slot === "nightlife" && mins < 19 * 60 + 30) {
        return {
          ...item,
          time: "21:15",
          category: "activity" as const,
          durationMinutes: Math.max(90, item.durationMinutes),
          notes: smartVenueNote(item.title, day.city || dest, item.notes),
        };
      }
      // Keep sunset/evening cruise spots after 16:30 — never move morning strolls or departure-day items past boarding time
      if (
        !isLast &&
        !/\bmorning\b/i.test(item.title) &&
        slot === "sunset" &&
        item.category !== "meal" &&
        mins < 15 * 60
      ) {
        return {
          ...item,
          time: "17:15",
          durationMinutes: Math.max(90, item.durationMinutes),
          notes: smartVenueNote(item.title, day.city || dest, item.notes),
        };
      }
      return {
        ...item,
        notes: smartVenueNote(item.title, day.city || dest, item.notes),
      };
    });

    // Sort chronologically inside the day
    fixedItems.sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));

    // Ensure non-final days clearly return to the hotel for the night
    const hasReturnToHotel = fixedItems.some((it) =>
      /return\s+(?:transfer\s+)?to|back\s+to|overnight|rest\s+at\s+hotel/i.test(`${it.title} ${it.notes}`),
    );
    if (!isLast && !hasReturnToHotel) {
      const lastItem = fixedItems[fixedItems.length - 1];
      const endMins = lastItem ? timeToMinutes(lastItem.time) + lastItem.durationMinutes : 21 * 60;
      fixedItems.push({
        time: minutesToHHMM(Math.max(endMins + 15, 22 * 60)),
        title: `Return to ${safeHotel}`,
        category: "hotel",
        location: req.preferredArea || day.city || dest,
        durationMinutes: 30,
        estimatedCost: 0,
        currency: req.currency,
        notes: "Cab/auto back to your hotel for overnight rest.",
        verificationStatus: "estimated",
      });
    }

    return { ...day, items: fixedItems };
  });
}

const INDIA_HINTS =
  /\b(india|ahmedabad|goa|mumbai|delhi|bangalore|bengaluru|jaipur|udaipur|kochi|cochin|kerala|kerela|munnar|alleppey|alappuzha|varkala|kovalam|thekkady|wayanad|kumarakom|manali|shimla|rishikesh|varanasi|agra|hyderabad|chennai|pune|kolkata|surat|vadodara|rajkot|amritsar|darjeeling|ladakh|leh|andaman|pondicherry|gokarna|ooty|shillong|jodhpur|jaisalmer|mysore|pushkar)\b/i;

export function isLikelyIndiaDomestic(origin: string, destinations: string[]): boolean {
  return INDIA_HINTS.test(origin) && destinations.every((d) => INDIA_HINTS.test(d));
}

/** Computes a grounded per-room nightly budget cap so budget/economy trips never suggest luxury rates. */
export function computeNightlyRoomCap(req: RequirementsData): { maxNightly: number; targetNightly: number; floorNightly: number } {
  const domesticIndia = isLikelyIndiaDomestic(req.origin, req.destinations);
  const nights = Math.max(1, req.totalDays - 1);
  const inInr = req.currency === "INR";

  const tierCapsInr: Record<string, number> = {
    economy: 1800,
    "low-budget": 3000,
    "mid-range": 5200,
    premium: 10500,
    luxury: 22000,
    "ultra-luxury": 40000,
    custom: 4500,
  };
  const tierCapsIntlUsd: Record<string, number> = {
    economy: 55,
    "low-budget": 95,
    "mid-range": 160,
    premium: 290,
    luxury: 550,
    "ultra-luxury": 1000,
    custom: 140,
  };

  let maxNightly = domesticIndia
    ? inInr
      ? (tierCapsInr[req.budgetTier] ?? 3000)
      : Math.round((tierCapsInr[req.budgetTier] ?? 3000) / 88)
    : inInr
      ? Math.round((tierCapsIntlUsd[req.budgetTier] ?? 120) * 90)
      : (tierCapsIntlUsd[req.budgetTier] ?? 120);

  if (req.normalizedBudgetTotal && req.normalizedBudgetTotal > 0) {
    const stayShare = Math.round((req.normalizedBudgetTotal * 0.42) / (Math.max(1, req.rooms) * nights));
    if (stayShare > 0) {
      maxNightly = Math.min(maxNightly, Math.max(inInr ? 800 : 18, stayShare));
    }
  }

  const floorNightly = inInr ? (domesticIndia ? 500 : 1500) : domesticIndia ? 8 : 20;
  const targetNightly = Math.max(floorNightly, Math.round(maxNightly * 0.8));
  return { maxNightly, targetNightly, floorNightly };
}

/** Strict anti-hallucination check: keeps a numeric price ONLY if it appears verbatim in the retrieved snippet text. */
export function isPriceVerbatimInText(price: number, text: string): boolean {
  if (!Number.isFinite(price) || price <= 0) return false;
  const digits = String(Math.round(price));
  const normalizedText = text.replace(/[\s,_]/g, "");
  return normalizedText.includes(digits);
}

export function sourceFromSearch(
  idx: number,
  category: SourceRef["category"],
  item: { title: string; url: string; domain: string; retrievedAt: string; provider: string },
): SourceRef {
  return {
    id: `${category}-${idx}-${item.domain}-${item.title.slice(0, 12).replace(/\W+/g, "")}`,
    title: item.title,
    url: item.url,
    domain: item.domain,
    category,
    provider: item.domain,
    retrievedAt: item.retrievedAt,
    status: "research_result",
  };
}

