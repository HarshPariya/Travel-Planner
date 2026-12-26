// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { TravelPlanV1 } from "@/ai/schemas/plan";
import {
  repairScheduleConflicts,
  validateItinerarySchedule,
} from "@/lib/travel/itinerary-validator";
import {
  calculateBudgetLedger,
  computeHotelTradeOff,
} from "@/lib/travel/budget-math";
import {
  classifyFreshness,
  computeSearchFingerprint,
  isQuoteStale,
} from "@/lib/travel/provenance";
import {
  formatTimeInTimezone,
  resolveDestinationTimezone,
} from "@/lib/travel/timezone";
import { buildReplanProposal } from "@/lib/travel/replanner";
import { getTierQuotas } from "@/server/services/usage";

function makeSamplePlan(days = 4): TravelPlanV1 {
  const dailyItinerary = Array.from({ length: days }, (_, idx) => {
    const dayNum = idx + 1;
    const date = `2027-01-${String(10 + idx).padStart(2, "0")}`;
    return {
      dayNumber: dayNum,
      date,
      title: dayNum === 1 ? "Arrival in Goa" : `Exploring Goa Day ${dayNum}`,
      city: "Goa",
      dailyEstimatedCost: 6000,
      items: [
        { time: "10:00", title: "Hotel transfer & check-in", category: "hotel" as const, location: "Calangute", durationMinutes: 60, estimatedCost: 0, currency: "INR", notes: "Arrive & settle.", verificationStatus: "estimated" as const },
        { time: "12:00", title: "Baga Beach walk", category: "sightseeing" as const, location: "Baga", durationMinutes: 90, estimatedCost: 0, currency: "INR", notes: "Coastal walk.", verificationStatus: "research_result" as const },
        { time: "14:00", title: "Lunch at local café", category: "meal" as const, location: "Baga", durationMinutes: 60, estimatedCost: 1200, currency: "INR", notes: "Goan thali.", verificationStatus: "estimated" as const },
        { time: "16:30", title: "Fort Aguada sunset", category: "sightseeing" as const, location: "Sinquerim", durationMinutes: 90, estimatedCost: 0, currency: "INR", notes: "Sunset views.", verificationStatus: "research_result" as const },
        { time: "21:30", title: "Tito's Bar nightlife", category: "activity" as const, location: "Baga", durationMinutes: 120, estimatedCost: 2000, currency: "INR", notes: "Nightlife.", verificationStatus: "research_result" as const },
      ],
    };
  });

  return {
    schemaVersion: "1.0",
    tripSummary: "4-day Goa coastal escape.",
    preferences: {
      origin: "Surat",
      destinations: ["Goa"],
      tripType: "round-trip",
      departureDate: "2027-01-10",
      returnDate: "2027-01-13",
      totalDays: days,
      adults: 2,
      children: 0,
      infants: 0,
      travelersTotal: 2,
      companionType: "couple",
      rooms: 1,
      budgetTier: "mid-range",
      currency: "INR",
      normalizedBudgetTotal: 50000,
      accommodationType: "resort",
      starRatingPreference: 3,
      starRatingNote: "3-star preference",
      hasBookedHotel: false,
      stayAmenities: [],
      transportPreferences: ["train"],
      travelClass: "balanced",
      departureTimePreference: "flexible",
      preferNonStop: false,
      interests: ["beaches", "nightlife"],
      travelStyle: "balanced",
      foodPreferences: "Non-Veg",
      mustVisitPlaces: [],
      missingInfo: [],
      summary: "4-day Goa escape for 2 adults.",
    },
    destinations: [
      {
        name: "Goa",
        overview: "Coastal state with beaches, forts, and vibrant dining.",
        highlights: ["Baga Beach", "Fort Aguada"],
        localExperiences: ["Sunset cruise"],
        seasonalTips: ["Pleasant January weather."],
        nearbyAttractions: ["Calangute Beach", "Candolim"],
        verificationStatus: "research_result",
        retrievedAt: "2027-01-01T00:00:00.000Z",
      },
    ],
    transportation: [],
    hotels: [],
    attractions: [],
    restaurants: [],
    routes: [],
    weather: [],
    budget: {
      currency: "INR",
      estimatedTotal: 24000,
      targetBudget: 50000,
      remainingBudget: 26000,
      withinBudget: true,
      transportation: 5000,
      accommodation: 9000,
      food: 5000,
      activities: 2500,
      localTravel: 1500,
      taxesAndFees: 1000,
      note: "Estimated total.",
      alternatives: [],
      verificationStatus: "estimated",
      options: [
        { tier: "economical", currency: "INR", total: 18000, transportation: 4000, accommodation: 6000, food: 4000, activities: 2000, localTravel: 1000, taxesAndFees: 1000, summary: "Budget stay" },
        { tier: "balanced", currency: "INR", total: 24000, transportation: 5000, accommodation: 9000, food: 5000, activities: 2500, localTravel: 1500, taxesAndFees: 1000, summary: "Mid-range" },
        { tier: "premium", currency: "INR", total: 42000, transportation: 10000, accommodation: 18000, food: 7000, activities: 3500, localTravel: 2000, taxesAndFees: 1500, summary: "Boutique" },
      ],
    },
    dailyItinerary,
    sources: [],
    bookingLinks: [],
    warnings: [],
    limitations: [],
    generatedAt: "2027-01-01T00:00:00.000Z",
    verification: {
      passed: true,
      checksRun: 6,
      completenessScore: 100,
      missingSections: [],
      warnings: [],
      limitations: [],
      flaggedItems: [],
      verifiedAt: "2027-01-01T00:00:00.000Z",
    },
  };
}

describe("Production V2 — deterministic itinerary validator & repair", () => {
  it("flags overlap, pre-arrival activity, daytime nightlife, closed days, and missing hours", () => {
    const plan = makeSamplePlan(2);
    plan.dailyItinerary[0]!.items.push(
      { time: "09:00", title: "Morning museum", category: "sightseeing", location: "Panaji", durationMinutes: 90, estimatedCost: 200, currency: "INR", notes: "", verificationStatus: "estimated" },
      { time: "10:15", title: "Club Tito's", category: "activity", location: "Baga", durationMinutes: 120, estimatedCost: 0, currency: "INR", notes: "", verificationStatus: "estimated" },
    );
    const res = validateItinerarySchedule(plan.dailyItinerary, {
      arrivalTime: "15:00",
      departureTime: "18:00",
      openingHours: {
        "Morning museum": { open: "10:00", close: "17:00", closedDays: [0] }, // 2027-01-10 is Sunday (0)
      },
    });
    expect(res.valid).toBe(false);
    const codes = new Set(res.conflicts.map((c) => c.code));
    expect(codes.has("BEFORE_ARRIVAL")).toBe(true);
    expect(codes.has("NIGHTLIFE_DAYTIME")).toBe(true);
    expect(codes.has("OVERLAP")).toBe(true);
    expect(codes.has("CLOSED_DAY")).toBe(true);
    expect(res.missingInformation.some((m) => m.includes("Fort Aguada"))).toBe(true);
  });

  it("repairs overlaps and daytime nightlife cleanly with bounded passes", () => {
    const plan = makeSamplePlan(1);
    plan.dailyItinerary[0]!.items = [
      { time: "11:00", title: "Tito's Bar", category: "activity", location: "Baga", durationMinutes: 90, estimatedCost: 0, currency: "INR", notes: "", verificationStatus: "estimated" },
      { time: "11:30", title: "Baga Beach", category: "sightseeing", location: "Baga", durationMinutes: 60, estimatedCost: 0, currency: "INR", notes: "", verificationStatus: "estimated" },
    ];
    const { days, validation } = repairScheduleConflicts(plan.dailyItinerary, { arrivalTime: "10:00" });
    const titos = days[0]!.items.find((i) => i.title.includes("Tito"));
    expect(titos?.time).toBe("21:00");
    expect(validation.valid).toBe(true);
  });

  it("warns on rushed days for families with children or elderly travelers", () => {
    const plan = makeSamplePlan(1);
    plan.dailyItinerary[0]!.items = Array.from({ length: 7 }, (_, i) => ({
      time: `${String(9 + i * 2).padStart(2, "0")}:00`,
      title: `Beach stop ${i + 1}`,
      category: "sightseeing" as const,
      location: "Goa",
      durationMinutes: 60,
      estimatedCost: 0,
      currency: "INR",
      notes: "",
      verificationStatus: "estimated" as const,
    }));
    const res = validateItinerarySchedule(plan.dailyItinerary, { hasChildrenOrElderly: true });
    expect(res.warnings.some((w) => w.includes("rushed"))).toBe(true);
  });
});

describe("Production V2 — deterministic budget ledger", () => {
  it("keeps full trip cost separate from already-paid reservations without double-counting", () => {
    const ledger = calculateBudgetLedger({
      currency: "INR",
      travelersTotal: 2,
      totalDays: 4,
      transportation: 10000,
      accommodation: 20000,
      food: 10000,
      activities: 5000,
      localTravel: 3000,
      taxesAndFees: 2000,
      paidReservations: [
        { amountPaid: 20000, currency: "INR", status: "booking_confirmed" },
        { amountPaid: 5000, currency: "INR", status: "booking_cancelled" },
      ],
      targetBudget: 45000,
    });
    expect(ledger.userPaidTotal).toBe(20000);
    expect(ledger.totalTripCost).toBeGreaterThan(50000);
    expect(ledger.remainingUnpaidCost).toBe(ledger.totalTripCost - 20000);
    expect(ledger.withinTarget).toBe(false);
    expect(ledger.explanation).toContain("exceeds target");
  });

  it("computes real hotel savings trade-offs only when cheaper", () => {
    expect(
      computeHotelTradeOff({
        currentStayTotal: 20000,
        alternativeStayTotal: 13600,
        currentLabel: "4-star stay",
        alternativeLabel: "3-star stay",
        currency: "INR",
      }),
    ).toContain("6,400");
    expect(
      computeHotelTradeOff({
        currentStayTotal: 10000,
        alternativeStayTotal: 12000,
        currentLabel: "A",
        alternativeLabel: "B",
        currency: "INR",
      }),
    ).toBeNull();
  });
});

describe("Production V2 — provenance freshness & search fingerprints", () => {
  it("invalidates stale quotes and changes fingerprint when occupancy/dates change", () => {
    const oldIso = new Date(Date.now() - 120 * 60_000).toISOString();
    const freshIso = new Date().toISOString();
    expect(isQuoteStale(oldIso, 60)).toBe(true);
    expect(isQuoteStale(freshIso, 60)).toBe(false);
    expect(classifyFreshness(oldIso, "live_verified", 60)).toBe("cached_result");
    expect(classifyFreshness(freshIso, "live_verified", 60)).toBe("live_provider_result");

    const fp1 = computeSearchFingerprint({ destinations: ["Goa"], departureDate: "2027-01-10", adults: 2, children: 0, rooms: 1, currency: "INR" });
    const fp2 = computeSearchFingerprint({ destinations: ["Goa"], departureDate: "2027-01-10", adults: 3, children: 0, rooms: 1, currency: "INR" });
    expect(fp1).not.toBe(fp2);
  });
});

describe("Production V2 — destination timezones", () => {
  it("resolves accurate IANA zones and formats local dates", () => {
    expect(resolveDestinationTimezone("Goa, India")).toBe("Asia/Kolkata");
    expect(resolveDestinationTimezone("Kyoto, Japan")).toBe("Asia/Tokyo");
    expect(resolveDestinationTimezone("Bali")).toBe("Asia/Makassar");
    const formatted = formatTimeInTimezone(new Date("2027-01-10T06:00:00Z"), "Asia/Kolkata");
    expect(formatted.dateIso).toBe("2027-01-10");
    expect(formatted.timeLabel).toContain("11:30");
  });
});

describe("Production V2 — dependency-aware disruption replanner", () => {
  it("handles 3h flight delay on Day 1/2 while keeping Days 3–4 untouched", () => {
    const plan = makeSamplePlan(4);
    const proposal = buildReplanProposal({
      plan,
      trigger: "flight_delayed",
      delayHours: 3,
      reservations: [{ title: "Radisson Blu Resort", kind: "hotel", status: "booking_confirmed" }],
    });
    expect(proposal.affectedDays).toContain(1);
    expect(proposal.unaffectedDays).toContain(3);
    expect(proposal.unaffectedDays).toContain(4);
    expect(proposal.reservationImpacts[0]).toContain("Radisson Blu Resort");
  });

  it("handles rain disruption, skip activity, slower pace, and trip extension", () => {
    const plan = makeSamplePlan(3);
    const rain = buildReplanProposal({ plan, trigger: "rain_disruption", targetDay: 2 });
    expect(rain.affectedDays).toEqual([2]);
    expect(rain.unaffectedDays).toEqual([1, 3]);
    expect(rain.proposedPlan.dailyItinerary[1]!.items.some((i) => i.title.startsWith("Indoor alternative"))).toBe(true);

    const skipped = buildReplanProposal({ plan, trigger: "skip_activity", skipTitle: "Fort Aguada" });
    expect(skipped.changes.length).toBeGreaterThan(0);

    const extended = buildReplanProposal({ plan, trigger: "extend_trip" });
    expect(extended.proposedPlan.dailyItinerary.length).toBe(4);
    expect(extended.costDelta).toBeGreaterThan(0);
    expect(extended.reservationImpacts.length).toBe(1);
  });
});

describe("Production V2 — configurable tier quotas", () => {
  it("enforces ascending limits across free, pro, and premium tiers", () => {
    const free = getTierQuotas("free");
    const pro = getTierQuotas("pro");
    const prem = getTierQuotas("premium");
    expect(pro.dailyRuns).toBeGreaterThan(free.dailyRuns);
    expect(prem.dailyRuns).toBeGreaterThan(pro.dailyRuns);
    expect(prem.concurrentRuns).toBeGreaterThan(free.concurrentRuns);
  });
});
