import { Annotation, END, MemorySaver, START, StateGraph } from "@langchain/langgraph";
import { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";
import {
  travelPlanV1Schema,
  type ActivityOrFood,
  type BudgetBreakdown,
  type DestinationInfo,
  type HotelOption,
  type ItineraryDay,
  type RequirementsData,
  type RouteLeg,
  type SourceRef,
  type TransportOption,
  type TravelPlanV1,
  type VerificationReport,
  type WeatherReport,
} from "@/ai/schemas/plan";
import {
  runActivitiesFoodAgent,
  runBudgetAgent,
  runDestinationResearch,
  runHotelResearchAgent,
  runItineraryAgent,
  runMapsRouteAgent,
  runRequirementAnalyst,
  runTransportationAgent,
  runVerificationAgent,
  runWeatherAgent,
} from "@/ai/agents/workers";
import {
  EXECUTION_LIMITS,
  filterSafeUrls,
  sanitizeOutputText,
  withTimeout,
  type AgentName,
} from "@/ai/guardrails/guard";
import type { TripInput } from "@/lib/validations/travel";
import { getEnv } from "@/lib/env";
import { getMongoClientPromise, isMongoConfigured } from "@/lib/db/mongo-client";

export interface AgentProgressPayload {
  agent: AgentName;
  status: "pending" | "running" | "completed" | "warning" | "failed";
  task: string;
  summary?: string;
  error?: string;
  startedAt?: Date;
  completedAt?: Date;
}

export type ProgressEmitter = (event: AgentProgressPayload) => Promise<void> | void;

const replace = <T>(def: () => T) => Annotation<T>({ reducer: (_, y) => y, default: def });
const append = <T>() => Annotation<T[]>({ reducer: (x, y) => x.concat(y), default: () => [] });

const TravelGraphState = Annotation.Root({
  input: Annotation<TripInput>(),
  requirements: replace<RequirementsData | null>(() => null),
  destinations: replace<DestinationInfo[]>(() => []),
  transportation: replace<TransportOption[]>(() => []),
  hotels: replace<HotelOption[]>(() => []),
  attractions: replace<ActivityOrFood[]>(() => []),
  restaurants: replace<ActivityOrFood[]>(() => []),
  routes: replace<RouteLeg[]>(() => []),
  weather: replace<WeatherReport[]>(() => []),
  budget: replace<BudgetBreakdown | null>(() => null),
  dailyItinerary: replace<ItineraryDay[]>(() => []),
  sources: append<SourceRef>(),
  warnings: append<string>(),
  verification: replace<VerificationReport | null>(() => null),
  finalPlan: replace<TravelPlanV1 | null>(() => null),
});

async function getCheckpointer() {
  if (!isMongoConfigured()) return new MemorySaver();
  try {
    const client = await getMongoClientPromise();
    return new MongoDBSaver({ client, dbName: getEnv().MONGODB_DB_NAME });
  } catch {
    return new MemorySaver();
  }
}

/**
 * LangGraph multi-agent orchestrator using parallel DAG fan-out / fan-in:
 *   requirements -> [destinations, transport, hotels, weather] -> activities -> [routes, budget] -> itinerary -> verify -> finalize
 * Enforces durable checkpointing, global run deadline, per-node timeouts, cancellation, and output sanitization.
 */
export async function runTravelOrchestrator(params: {
  input: TripInput;
  threadId: string;
  onProgress?: ProgressEmitter;
  resumeFromCheckpoint?: boolean;
  shouldCancel?: () => Promise<boolean>;
}): Promise<TravelPlanV1> {
  const emit: ProgressEmitter = params.onProgress ?? (() => undefined);
  const deadline = Date.now() + EXECUTION_LIMITS.maxRunDurationMs;

  async function runNode<T extends { summary: string }>(
    agent: AgentName,
    task: string,
    fn: () => Promise<T>,
    timeoutMs = 35_000,
  ): Promise<T> {
    if (params.shouldCancel && (await params.shouldCancel())) {
      throw new Error("Run cancelled by user.");
    }
    const remainingMs = Math.min(timeoutMs, deadline - Date.now());
    const startedAt = new Date();
    await emit({ agent, status: "running", task, startedAt });
    try {
      const res = await withTimeout(fn(), remainingMs, agent);
      await emit({
        agent,
        status: "completed",
        task,
        summary: sanitizeOutputText(res.summary),
        startedAt,
        completedAt: new Date(),
      });
      return res;
    } catch (err) {
      const error = sanitizeOutputText(err instanceof Error ? err.message : "Agent execution error.");
      await emit({ agent, status: "failed", task, error, startedAt, completedAt: new Date() });
      throw err;
    }
  }

  const graph = new StateGraph(TravelGraphState)
    .addNode("node_requirements", async (s) => {
      const r = await runNode("requirement_analyst", "Analyzing travel requirements & budget preferences", () =>
        runRequirementAnalyst(s.input),
      );
      return { requirements: r.requirements, warnings: r.warnings };
    })
    .addNode("node_destinations", async (s) => {
      const r = await runNode("destination_research", "Researching destinations & trusted travel sources", () =>
        runDestinationResearch(s.requirements!),
      );
      return { destinations: r.destinations, sources: r.sources, warnings: r.warnings };
    })
    .addNode("node_transport", async (s) => {
      const r = await runNode("transportation", "Finding flights, trains & ground transport options", () =>
        runTransportationAgent(s.requirements!),
      );
      return { transportation: r.options, sources: r.sources, warnings: r.warnings };
    })
    .addNode("node_hotels", async (s) => {
      const r = await runNode("hotel_research", "Finding real stays within your budget", () =>
        runHotelResearchAgent(s.requirements!), 42_000,
      );
      return { hotels: r.hotels, sources: r.sources, warnings: r.warnings };
    })
    .addNode("node_weather", async (s) => {
      const r = await runNode("weather_conditions", "Checking weather forecasts & seasonal conditions", () =>
        runWeatherAgent(s.requirements!),
      );
      return { weather: r.weather, warnings: r.warnings };
    })
    .addNode("node_activities", async (s) => {
      const r = await runNode("activities_food", "Curating attractions & restaurants near your stay", () =>
        runActivitiesFoodAgent(s.requirements!, s.hotels), 45_000,
      );
      return { attractions: r.attractions, restaurants: r.restaurants, sources: r.sources, warnings: r.warnings };
    })
    .addNode("node_routes", async (s) => {
      const r = await runNode("maps_route", "Optimizing sightseeing routes & distances", () =>
        runMapsRouteAgent(s.requirements!, s.attractions),
      );
      return { routes: r.routes, warnings: r.warnings };
    })
    .addNode("node_budget", async (s) => {
      const r = await runNode("budget_optimizer", "Calculating 3-tier budget comparison", () =>
        runBudgetAgent(s.requirements!, s.hotels, s.transportation),
      );
      return { budget: r.budget, warnings: r.warnings };
    })
    .addNode("node_itinerary", async (s) => {
      const r = await runNode("itinerary_generator", "Building complete day-by-day itinerary schedule", () =>
        runItineraryAgent({
          req: s.requirements!,
          destinations: s.destinations,
          attractions: s.attractions,
          restaurants: s.restaurants,
          hotels: s.hotels,
        }), 55_000,
      );
      return { dailyItinerary: r.days, warnings: r.warnings };
    })
    .addNode("node_verify", async (s) => {
      const r = await runNode("verification_safety", "Verifying sources, dates, prices & safety guardrails", () =>
        runVerificationAgent({
          req: s.requirements!,
          hotels: s.hotels,
          transport: s.transportation,
          attractions: s.attractions,
          restaurants: s.restaurants,
          sources: s.sources,
          days: s.dailyItinerary,
          warnings: s.warnings,
        }),
      );
      return { verification: r.report };
    })
    .addNode("node_finalize", async (s) => {
      const safeSources = filterSafeUrls(s.sources).filter((src): src is SourceRef => Boolean(src.url));
      const sources = Array.from(new Map(safeSources.map((src) => [src.url, src])).values());
      const bookingLinks = filterSafeUrls([
        ...s.hotels.filter((h) => h.bookingUrl).slice(0, 5).map((h) => ({ label: h.name, provider: h.provider, url: h.bookingUrl!, itemType: "hotel" as const })),
        ...s.transportation.filter((t) => t.bookingUrl).slice(0, 4).map((t) => ({ label: `${t.mode}: ${t.origin} → ${t.destination}`, provider: t.provider, url: t.bookingUrl!, itemType: "transport" as const })),
      ]).filter((b): b is { label: string; provider: string; url: string; itemType: "hotel" | "transport" } => Boolean(b.url));

      const plan = travelPlanV1Schema.parse({
        schemaVersion: "1.0",
        generatedAt: new Date().toISOString(),
        tripSummary: sanitizeOutputText(s.requirements!.summary),
        preferences: s.requirements!,
        destinations: s.destinations,
        transportation: s.transportation,
        hotels: s.hotels,
        attractions: s.attractions,
        restaurants: s.restaurants,
        routes: s.routes,
        weather: s.weather,
        budget: s.budget!,
        dailyItinerary: s.dailyItinerary,
        bookingLinks,
        sources,
        verification: s.verification!,
        warnings: s.verification!.warnings.map(sanitizeOutputText),
        limitations: s.verification!.limitations.map(sanitizeOutputText),
      });

      await emit({
        agent: "orchestrator",
        status: "completed",
        task: "Finalizing travel plan",
        summary: `Plan ready with ${plan.dailyItinerary.length} day(s), ${plan.hotels.length} stay(s), and ${plan.sources.length} cited source(s).`,
        completedAt: new Date(),
      });
      return { finalPlan: plan };
    })
    .addEdge(START, "node_requirements")
    .addEdge("node_requirements", "node_destinations")
    .addEdge("node_requirements", "node_transport")
    .addEdge("node_requirements", "node_hotels")
    .addEdge("node_requirements", "node_weather")
    .addEdge(["node_destinations", "node_transport", "node_hotels", "node_weather"], "node_activities")
    .addEdge("node_activities", "node_routes")
    .addEdge("node_activities", "node_budget")
    .addEdge(["node_routes", "node_budget"], "node_itinerary")
    .addEdge("node_itinerary", "node_verify")
    .addEdge("node_verify", "node_finalize")
    .addEdge("node_finalize", END);

  const app = graph.compile({ checkpointer: await getCheckpointer() });
  const config = { configurable: { thread_id: params.threadId }, recursionLimit: EXECUTION_LIMITS.maxIterations };

  await emit({ agent: "orchestrator", status: "running", task: "Coordinating travel specialists in parallel", startedAt: new Date() });

  const result = params.resumeFromCheckpoint
    ? await app.invoke(null, config)
    : await app.invoke({ input: params.input }, config);

  if (!result?.finalPlan) throw new Error("Orchestrator finished without producing a final travel plan.");
  return result.finalPlan;
}
