import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { MemorySaver } from "@langchain/langgraph-checkpoint";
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
import { EXECUTION_LIMITS, withTimeout, type AgentName } from "@/ai/guardrails/guard";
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

const TravelGraphState = Annotation.Root({
  input: Annotation<TripInput>(),
  stepIndex: Annotation<number>({ reducer: (_, y) => y, default: () => 0 }),
  requirements: Annotation<RequirementsData | null>({ reducer: (_, y) => y, default: () => null }),
  destinations: Annotation<DestinationInfo[]>({ reducer: (_, y) => y, default: () => [] }),
  transportation: Annotation<TransportOption[]>({ reducer: (_, y) => y, default: () => [] }),
  hotels: Annotation<HotelOption[]>({ reducer: (_, y) => y, default: () => [] }),
  attractions: Annotation<ActivityOrFood[]>({ reducer: (_, y) => y, default: () => [] }),
  restaurants: Annotation<ActivityOrFood[]>({ reducer: (_, y) => y, default: () => [] }),
  routes: Annotation<RouteLeg[]>({ reducer: (_, y) => y, default: () => [] }),
  weather: Annotation<WeatherReport[]>({ reducer: (_, y) => y, default: () => [] }),
  budget: Annotation<BudgetBreakdown | null>({ reducer: (_, y) => y, default: () => null }),
  dailyItinerary: Annotation<ItineraryDay[]>({ reducer: (_, y) => y, default: () => [] }),
  sources: Annotation<SourceRef[]>({ reducer: (x, y) => [...x, ...y], default: () => [] }),
  warnings: Annotation<string[]>({ reducer: (x, y) => [...x, ...y], default: () => [] }),
  verification: Annotation<VerificationReport | null>({ reducer: (_, y) => y, default: () => null }),
  nextNode: Annotation<string>({ reducer: (_, y) => y, default: () => "node_requirement_analyst" }),
  finalPlan: Annotation<TravelPlanV1 | null>({ reducer: (_, y) => y, default: () => null }),
});

type GraphState = typeof TravelGraphState.State;

const PIPELINE_ORDER = [
  "node_requirement_analyst",
  "node_destination_research",
  "node_transportation",
  "node_hotel_research",
  "node_activities_food",
  "node_weather_conditions",
  "node_maps_route",
  "node_budget_optimizer",
  "node_itinerary_generator",
  "node_verification_safety",
] as const;

async function getCheckpointer() {
  if (isMongoConfigured()) {
    try {
      const client = await getMongoClientPromise();
      return new MongoDBSaver({ client, dbName: getEnv().MONGODB_DB_NAME });
    } catch {
      return new MemorySaver();
    }
  }
  return new MemorySaver();
}

/**
 * Central LangGraph Supervisor Orchestrator coordinating all 10 specialized agents.
 * - Deterministic dependency ordering via supervisor routing.
 * - Durable checkpointing per super-step (MongoDBSaver when configured).
 * - Hard iteration limit, per-agent timeouts, user-safe progress events (no chain-of-thought leaks).
 */
export async function runTravelOrchestrator(params: {
  input: TripInput;
  threadId: string;
  onProgress?: ProgressEmitter;
  resumeFromCheckpoint?: boolean;
  shouldCancel?: () => Promise<boolean>;
}): Promise<TravelPlanV1> {
  const emit: ProgressEmitter = params.onProgress ?? (() => undefined);

  async function wrap<T>(
    agent: AgentName,
    task: string,
    fn: () => Promise<T & { summary: string }>,
    timeoutMs = 35_000,
  ): Promise<T & { summary: string }> {
    if (params.shouldCancel && (await params.shouldCancel())) {
      throw new Error("Run cancelled by user.");
    }
    const startedAt = new Date();
    await emit({ agent, status: "running", task, startedAt });
    try {
      const res = await withTimeout(fn(), timeoutMs, agent);
      await emit({ agent, status: "completed", task, summary: res.summary, startedAt, completedAt: new Date() });
      return res;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Agent execution error.";
      await emit({ agent, status: "failed", task, error: message, startedAt, completedAt: new Date() });
      throw err;
    }
  }

  const supervisor = (state: GraphState) => {
    if (state.stepIndex >= EXECUTION_LIMITS.maxIterations || state.stepIndex >= PIPELINE_ORDER.length) {
      return { nextNode: "finalize" };
    }
    return { nextNode: PIPELINE_ORDER[state.stepIndex]! };
  };

  const graph = new StateGraph(TravelGraphState)
    .addNode("supervisor", supervisor)
    .addNode("node_requirement_analyst", async (state) => {
      const res = await wrap("requirement_analyst", "Analyzing travel requirements & budget preferences", () =>
        runRequirementAnalyst(state.input),
      );
      return { requirements: res.requirements, warnings: res.warnings, stepIndex: state.stepIndex + 1 };
    })
    .addNode("node_destination_research", async (state) => {
      const res = await wrap("destination_research", "Researching destinations & trusted travel sources", () =>
        runDestinationResearch(state.requirements!),
      );
      return { destinations: res.destinations, sources: res.sources, warnings: res.warnings, stepIndex: state.stepIndex + 1 };
    })
    .addNode("node_transportation", async (state) => {
      const res = await wrap("transportation", "Finding flights, trains & ground transport options", () =>
        runTransportationAgent(state.requirements!),
      );
      return { transportation: res.options, sources: res.sources, warnings: res.warnings, stepIndex: state.stepIndex + 1 };
    })
    .addNode("node_hotel_research", async (state) => {
      const res = await wrap(
        "hotel_research",
        "Finding real stays within your budget",
        () => runHotelResearchAgent(state.requirements!),
        42_000,
      );
      return { hotels: res.hotels, sources: res.sources, warnings: res.warnings, stepIndex: state.stepIndex + 1 };
    })
    .addNode("node_activities_food", async (state) => {
      const res = await wrap(
        "activities_food",
        "Curating attractions & restaurants near your stay",
        () => runActivitiesFoodAgent(state.requirements!, state.hotels),
        45_000,
      );
      return {
        attractions: res.attractions,
        restaurants: res.restaurants,
        sources: res.sources,
        warnings: res.warnings,
        stepIndex: state.stepIndex + 1,
      };
    })
    .addNode("node_weather_conditions", async (state) => {
      const res = await wrap("weather_conditions", "Checking weather forecasts & seasonal conditions", () =>
        runWeatherAgent(state.requirements!),
      );
      return { weather: res.weather, warnings: res.warnings, stepIndex: state.stepIndex + 1 };
    })
    .addNode("node_maps_route", async (state) => {
      const res = await wrap("maps_route", "Optimizing sightseeing routes & distances", () =>
        runMapsRouteAgent(state.requirements!, state.attractions),
      );
      return { routes: res.routes, warnings: res.warnings, stepIndex: state.stepIndex + 1 };
    })
    .addNode("node_budget_optimizer", async (state) => {
      const res = await wrap("budget_optimizer", "Calculating 3-tier budget comparison", () =>
        runBudgetAgent(state.requirements!, state.hotels, state.transportation),
      );
      return { budget: res.budget, warnings: res.warnings, stepIndex: state.stepIndex + 1 };
    })
    .addNode("node_itinerary_generator", async (state) => {
      const res = await wrap(
        "itinerary_generator",
        "Building complete day-by-day itinerary schedule",
        () =>
          runItineraryAgent({
            req: state.requirements!,
            destinations: state.destinations,
            attractions: state.attractions,
            restaurants: state.restaurants,
            hotels: state.hotels,
          }),
        55_000,
      );
      return { dailyItinerary: res.days, warnings: res.warnings, stepIndex: state.stepIndex + 1 };
    })
    .addNode("node_verification_safety", async (state) => {
      const res = await wrap("verification_safety", "Verifying sources, dates, prices & safety guardrails", () =>
        runVerificationAgent({
          req: state.requirements!,
          hotels: state.hotels,
          transport: state.transportation,
          attractions: state.attractions,
          restaurants: state.restaurants,
          sources: state.sources,
          days: state.dailyItinerary,
          warnings: state.warnings,
        }),
      );
      return { verification: res.report, stepIndex: state.stepIndex + 1 };
    })
    .addNode("finalize", async (state) => {
      const dedupSources = Array.from(new Map(state.sources.map((s) => [s.url, s])).values());
      const bookingLinks = [
        ...state.hotels
          .filter((h) => h.bookingUrl)
          .slice(0, 5)
          .map((h) => ({ label: h.name, provider: h.provider, url: h.bookingUrl!, itemType: "hotel" as const })),
        ...state.transportation
          .filter((t) => t.bookingUrl)
          .slice(0, 4)
          .map((t) => ({ label: `${t.mode}: ${t.origin} → ${t.destination}`, provider: t.provider, url: t.bookingUrl!, itemType: "transport" as const })),
      ];

      const plan = travelPlanV1Schema.parse({
        schemaVersion: "1.0",
        generatedAt: new Date().toISOString(),
        tripSummary: state.requirements!.summary,
        preferences: state.requirements!,
        destinations: state.destinations,
        transportation: state.transportation,
        hotels: state.hotels,
        attractions: state.attractions,
        restaurants: state.restaurants,
        routes: state.routes,
        weather: state.weather,
        budget: state.budget!,
        dailyItinerary: state.dailyItinerary,
        bookingLinks,
        sources: dedupSources,
        verification: state.verification!,
        warnings: state.verification!.warnings,
        limitations: state.verification!.limitations,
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
    .addEdge(START, "supervisor")
    .addConditionalEdges("supervisor", (s) => s.nextNode, {
      node_requirement_analyst: "node_requirement_analyst",
      node_destination_research: "node_destination_research",
      node_transportation: "node_transportation",
      node_hotel_research: "node_hotel_research",
      node_activities_food: "node_activities_food",
      node_weather_conditions: "node_weather_conditions",
      node_maps_route: "node_maps_route",
      node_budget_optimizer: "node_budget_optimizer",
      node_itinerary_generator: "node_itinerary_generator",
      node_verification_safety: "node_verification_safety",
      finalize: "finalize",
    })
    .addEdge("node_requirement_analyst", "supervisor")
    .addEdge("node_destination_research", "supervisor")
    .addEdge("node_transportation", "supervisor")
    .addEdge("node_hotel_research", "supervisor")
    .addEdge("node_activities_food", "supervisor")
    .addEdge("node_weather_conditions", "supervisor")
    .addEdge("node_maps_route", "supervisor")
    .addEdge("node_budget_optimizer", "supervisor")
    .addEdge("node_itinerary_generator", "supervisor")
    .addEdge("node_verification_safety", "supervisor")
    .addEdge("finalize", END);

  const checkpointer = await getCheckpointer();
  const app = graph.compile({ checkpointer });
  const config = { configurable: { thread_id: params.threadId }, recursionLimit: 32 };

  await emit({ agent: "orchestrator", status: "running", task: "Coordinating your travel specialists sequentially", startedAt: new Date() });

  const result = params.resumeFromCheckpoint
    ? await app.invoke(null, config)
    : await app.invoke({ input: params.input }, config);

  if (!result?.finalPlan) throw new Error("Orchestrator finished without producing a final travel plan.");
  return result.finalPlan;
}
