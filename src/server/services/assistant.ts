import { z } from "zod";
import { generateStructuredJson, isGroqConfigured } from "@/server/integrations/groq";
import { detectPromptInjection, fenceUntrustedData, redactSecrets } from "@/lib/security/sanitize";
import { runActivitiesFoodAgent, runBudgetAgent, runItineraryAgent, runVerificationAgent } from "@/ai/agents/workers";
import { getOwnedTrip, persistPlanVersion } from "@/server/repositories/trips";
import { Models } from "@/lib/db/models";
import { connectDb } from "@/lib/db/mongoose";
import type { TravelPlanV1 } from "@/ai/schemas/plan";
import type { TripInput } from "@/lib/validations/travel";

const intentSchema = z.object({
  action: z
    .enum([
      "cheaper_budget",
      "luxury_upgrade",
      "rebuild_itinerary",
      "find_more_restaurants",
      "add_destination",
      "remove_last_activity",
      "add_activity",
      "answer_only",
    ])
    .catch("answer_only"),
  budgetAmount: z.preprocess((v) => {
    if (v === null || v === undefined || v === "") return undefined;
    const n = Number(String(v).replace(/[^0-9.]/g, ""));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }, z.number().positive().optional()),
  destinationToAdd: z.preprocess(
    (v) => (typeof v === "string" && v.trim().length >= 2 ? v.trim().slice(0, 80) : undefined),
    z.string().optional(),
  ),
  activityToAdd: z.preprocess(
    (v) => (typeof v === "string" && v.trim().length >= 2 ? v.trim().slice(0, 100) : undefined),
    z.string().optional(),
  ),
  dayNumber: z.preprocess((v) => {
    if (v === null || v === undefined || v === "") return undefined;
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= 1 ? n : undefined;
  }, z.number().int().positive().optional()),
  reply: z.preprocess((v) => String(v ?? "").trim(), z.string().min(2).max(1800)),
});

/**
 * Interactive Travel Concierge backed by the live saved trip context.
 * Tolerates nullable LLM fields, handles real itinerary rebuilds (morning-to-night + nightlife timing),
 * and keeps all replies free of internal tool/provider names.
 */
export async function handleAssistantMessage(params: { userId: string; tripId: string; message: string }) {
  await connectDb();
  const injection = detectPromptInjection(params.message);
  if (injection.flagged) {
    return {
      reply:
        "I can only help with your travel plans, itinerary, stays, food, transport, and budget. Ask me how you'd like to improve your trip!",
      appliedVersion: null,
      scopedAgents: [] as string[],
    };
  }

  const owned = await getOwnedTrip(params.userId, params.tripId);
  const currentPlan = owned.latestItinerary?.plan as TravelPlanV1 | undefined;
  const currentInput = owned.preferences as TripInput | null;
  if (!currentPlan || !currentInput) {
    return {
      reply: "Please wait until your initial travel plan finishes building before chatting here.",
      appliedVersion: null,
      scopedAgents: [] as string[],
    };
  }

  const recentHistory = await Models.Conversation.find({ tripId: params.tripId, userId: params.userId })
    .sort({ createdAt: -1 })
    .limit(6)
    .lean();

  await Models.Conversation.create({
    tripId: params.tripId,
    userId: params.userId,
    role: "user",
    content: params.message,
  });

  let parsedIntent: z.infer<typeof intentSchema> = {
    action: "answer_only",
    reply: isGroqConfigured()
      ? "I had a brief hiccup generating your reply — please try sending that message again."
      : "The travel assistant is temporarily unavailable right now.",
  };

  if (isGroqConfigured()) {
    try {
      const fenced = fenceUntrustedData("user_message", params.message, 1100);
      const historyText = recentHistory
        .reverse()
        .map((h) => `${h.role}: ${h.content.slice(0, 220)}`)
        .join("\n");

      // Complete saved trip dossier so the concierge understands the ENTIRE plan before acting
      const tripSnapshot = {
        route: `${currentPlan.preferences.origin} -> ${currentPlan.preferences.destinations.join(", ")}`,
        tripType: currentPlan.preferences.tripType ?? "round-trip",
        dates: `${currentPlan.preferences.departureDate} (${currentPlan.preferences.totalDays} days)`,
        travelers: currentPlan.preferences.travelersTotal,
        companionType: currentPlan.preferences.companionType,
        rooms: currentPlan.preferences.rooms,
        accommodation: currentPlan.preferences.hasBookedHotel
          ? { alreadyBooked: true, hotelName: currentPlan.preferences.bookedHotelName, area: currentPlan.preferences.preferredArea }
          : { alreadyBooked: false, type: currentPlan.preferences.accommodationType, preferredArea: currentPlan.preferences.preferredArea },
        foodPreferences: currentPlan.preferences.foodPreferences,
        interests: currentPlan.preferences.interests,
        mustVisitPlaces: currentPlan.preferences.mustVisitPlaces,
        routesKm: currentPlan.routes.map((r) => ({ from: r.from, to: r.to, mode: r.mode, distanceKm: r.distanceKm, durationMinutes: r.durationMinutes })),
        budget: {
          currency: currentPlan.budget.currency,
          balancedTotalAllTravelers: currentPlan.budget.estimatedTotal,
          perPerson: Math.round(currentPlan.budget.estimatedTotal / Math.max(1, currentPlan.preferences.travelersTotal)),
          tiers: currentPlan.budget.options.map((o) => ({ tier: o.tier, total: o.total, stay: o.accommodation, transport: o.transportation, food: o.food })),
        },
        transportation: currentPlan.transportation.map((t) => ({ mode: t.mode, carrier: t.carrier, oneWayPerPerson: t.price, durationMin: t.durationMinutes })),
        hotels: currentPlan.hotels.map((h) => ({ name: h.name, location: h.location, booked: h.provider === "Your Booked Stay" })),
        attractions: currentPlan.attractions.map((a) => ({ name: a.name, area: a.area })),
        restaurants: currentPlan.restaurants.map((r) => ({ name: r.name, area: r.area, desc: r.description })),
        weather: currentPlan.weather.map((w) => ({ location: w.location, summary: w.summary })),
        itineraryDays: currentPlan.dailyItinerary.map((d) => ({
          day: d.dayNumber,
          date: d.date,
          title: d.title,
          items: d.items.map((i) => ({ time: i.time, category: i.category, title: i.title, location: i.location })),
        })),
      };

      const res = await generateStructuredJson({
        system: [
          "You are Meridian, a warm, experienced tour-company travel concierge helping the user refine their saved trip.",
          "Answer ANY travel question clearly and specifically using real place names, realistic local costs, proper timings (clubs/bars ONLY at night, forts/temples in morning, beaches/sunsets late afternoon), and the saved trip context.",
          'Pick ONE action:\n- "find_more_restaurants" when the user asks for more restaurants/cafés/food spots near their hotel.\n- "rebuild_itinerary" when the user asks to improve/upgrade/replan/fix their itinerary or schedule with a proper realistic day-by-day plan.\n- "cheaper_budget" when asking to lower costs / make it cheaper.\n- "luxury_upgrade" when asking to upgrade to luxury.\n- "add_destination" when asking to add another city.\n- "add_activity" when asking to add one specific place/activity.\n- "remove_last_activity" when asking to remove the last stop.\n- "answer_only" for general questions, tips, greetings, or explanations.',
          'Return JSON strictly matching: { "action": "...", "budgetAmount": null, "destinationToAdd": null, "activityToAdd": null, "dayNumber": null, "reply": "warm, concise, practical response" }.',
          "Never mention internal APIs, models, or vendor names. Never claim a booking is paid or confirmed.",
        ].join(" "),
        user: `Saved Trip:\n${JSON.stringify(tripSnapshot)}\n\nRecent Chat:\n${historyText || "None"}\n\n${fenced}`,
        schema: intentSchema,
        maxTokens: 1800,
        temperature: 0.4,
      });
      parsedIntent = res.data;
    } catch (err) {
      console.warn("[assistant] error:", err instanceof Error ? err.message : err);
    }
  }

  let updatedPlan: TravelPlanV1 | null = null;
  const scopedAgents: string[] = [];
  let label = "Assistant edit";

  if (parsedIntent.action === "find_more_restaurants") {
    const refreshed = await runActivitiesFoodAgent(currentPlan.preferences, currentPlan.hotels);
    const verified = await runVerificationAgent({
      req: currentPlan.preferences,
      hotels: currentPlan.hotels,
      transport: currentPlan.transportation,
      attractions: refreshed.attractions.length >= currentPlan.attractions.length ? refreshed.attractions : currentPlan.attractions,
      restaurants: refreshed.restaurants,
      sources: [...currentPlan.sources, ...refreshed.sources],
      days: currentPlan.dailyItinerary,
      warnings: [...currentPlan.warnings, ...refreshed.warnings],
    });
    updatedPlan = {
      ...currentPlan,
      attractions: refreshed.attractions.length >= currentPlan.attractions.length ? refreshed.attractions : currentPlan.attractions,
      restaurants: refreshed.restaurants,
      sources: Array.from(new Map([...currentPlan.sources, ...refreshed.sources].map((s) => [s.url, s])).values()),
      verification: verified.report,
      warnings: verified.report.warnings,
    };
    scopedAgents.push("activities_food", "verification_safety");
    label = "Found more restaurants near stay";
    parsedIntent.reply = `${parsedIntent.reply}\n\nUpdated your Attractions & Food tab with ${refreshed.restaurants.length} real restaurants & cafés near your stay: ${refreshed.restaurants.map((r) => r.name).join(", ")}.`;
  } else if (parsedIntent.action === "rebuild_itinerary") {
    const itin = await runItineraryAgent({
      req: currentPlan.preferences,
      destinations: currentPlan.destinations,
      attractions: currentPlan.attractions,
      restaurants: currentPlan.restaurants,
      hotels: currentPlan.hotels,
    });
    const budgetRes = await runBudgetAgent(currentPlan.preferences, currentPlan.hotels, currentPlan.transportation);
    const verified = await runVerificationAgent({
      req: currentPlan.preferences,
      hotels: currentPlan.hotels,
      transport: currentPlan.transportation,
      attractions: currentPlan.attractions,
      restaurants: currentPlan.restaurants,
      sources: currentPlan.sources,
      days: itin.days,
      warnings: [...currentPlan.warnings, ...itin.warnings],
    });
    updatedPlan = {
      ...currentPlan,
      budget: budgetRes.budget,
      dailyItinerary: itin.days,
      verification: verified.report,
      warnings: verified.report.warnings,
      limitations: verified.report.limitations,
    };
    scopedAgents.push("itinerary_generator", "budget_optimizer", "verification_safety");
    label = "Upgraded full morning-to-night itinerary";
    if (!/updated|rebuilt|saved|new version/i.test(parsedIntent.reply)) {
      parsedIntent.reply = `${parsedIntent.reply}\n\nI've rebuilt your complete ${itin.days.length}-day morning-to-night itinerary with realistic timings (station/airport transfers, hotel check-in, sunset & nightlife placed properly at night, and return to hotel each evening) plus an updated realistic budget estimate.`;
    }
  } else if (parsedIntent.action === "cheaper_budget" || parsedIntent.action === "luxury_upgrade") {
    const newTier = parsedIntent.action === "cheaper_budget" ? "economy" : "luxury";
    const nextInput: TripInput = {
      ...currentInput,
      budgetTier: newTier,
      budgetAmount: parsedIntent.budgetAmount ?? currentInput.budgetAmount,
    };
    const nextReq = { ...currentPlan.preferences, budgetTier: newTier, normalizedBudgetTotal: nextInput.budgetAmount };
    const { budget } = await runBudgetAgent(nextReq, currentPlan.hotels, currentPlan.transportation);
    updatedPlan = { ...currentPlan, preferences: nextReq, budget };
    await Models.TripPreference.updateOne({ tripId: params.tripId, userId: params.userId }, { $set: { input: nextInput } });
    scopedAgents.push("budget_optimizer");
    label = parsedIntent.action === "cheaper_budget" ? "Switched to economy budget" : "Upgraded to luxury tier";
  } else if (parsedIntent.action === "add_destination" && parsedIntent.destinationToAdd) {
    const dest = parsedIntent.destinationToAdd.trim();
    if (!currentPlan.destinations.some((d) => d.name.toLowerCase() === dest.toLowerCase())) {
      updatedPlan = {
        ...currentPlan,
        preferences: { ...currentPlan.preferences, destinations: [...currentPlan.preferences.destinations, dest] },
        destinations: [
          ...currentPlan.destinations,
          {
            name: dest,
            overview: `Added via concierge. Refresh the plan to gather dedicated travel highlights and links for ${dest}.`,
            highlights: [],
            localExperiences: [],
            seasonalTips: [],
            nearbyAttractions: [],
            verificationStatus: "not_verified",
            retrievedAt: new Date().toISOString(),
          },
        ],
      };
      scopedAgents.push("destination_research");
      label = `Added ${dest}`;
    }
  } else if (parsedIntent.action === "add_activity" && parsedIntent.activityToAdd && currentPlan.dailyItinerary.length) {
    const targetDay = Math.min(
      currentPlan.dailyItinerary.length,
      Math.max(1, parsedIntent.dayNumber ?? currentPlan.dailyItinerary.length),
    );
    const isNight = /\b(club|bar|pub|tito|mambo|night|lounge|casino|disco)\b/i.test(parsedIntent.activityToAdd);
    const days = currentPlan.dailyItinerary.map((d) =>
      d.dayNumber === targetDay
        ? {
            ...d,
            items: [
              ...d.items,
              {
                time: isNight ? "21:15" : "16:30",
                title: parsedIntent.activityToAdd!,
                category: "activity" as const,
                location: d.city,
                durationMinutes: isNight ? 120 : 90,
                estimatedCost: 0,
                currency: currentPlan.budget.currency,
                notes: isNight
                  ? "Evening/nightlife stop — verify entry policy & timing."
                  : "Added from your concierge chat.",
                verificationStatus: "estimated" as const,
              },
            ],
          }
        : d,
    );
    updatedPlan = { ...currentPlan, dailyItinerary: days };
    scopedAgents.push("itinerary_generator");
    label = `Added ${parsedIntent.activityToAdd}`;
  } else if (parsedIntent.action === "remove_last_activity" && currentPlan.dailyItinerary.length) {
    const days = currentPlan.dailyItinerary.map((d, i) =>
      i === currentPlan.dailyItinerary.length - 1 ? { ...d, items: d.items.slice(0, Math.max(1, d.items.length - 1)) } : d,
    );
    updatedPlan = { ...currentPlan, dailyItinerary: days };
    scopedAgents.push("itinerary_generator");
    label = "Removed last activity";
  }

  let appliedVersion: number | null = null;
  if (updatedPlan) {
    appliedVersion = await persistPlanVersion({
      userId: params.userId,
      tripId: params.tripId,
      plan: updatedPlan,
      label,
    });
  }

  const safeReply = redactSecrets(parsedIntent.reply);

  await Models.Conversation.create({
    tripId: params.tripId,
    userId: params.userId,
    role: "assistant",
    content: safeReply,
    appliedVersion: appliedVersion ?? undefined,
    scopedAgents,
  });

  return { reply: safeReply, appliedVersion, scopedAgents };
}
