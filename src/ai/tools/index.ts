import { assertToolAllowed, type AgentName, type ToolName } from "@/ai/guardrails/guard";
import { searchWebTavily } from "@/server/integrations/tavily";
import { computeRoute, searchPlaces } from "@/server/integrations/maps";
import { fetchWeatherForecast } from "@/server/integrations/weather";
import { getExchangeRate } from "@/server/integrations/currency";
import { searchAmadeusFlights, searchAmadeusHotelsByCity } from "@/server/integrations/amadeus";

export interface ToolContext {
  agent: AgentName;
  callsMade: { count: number };
  maxCalls: number;
}

function consume(ctx: ToolContext, tool: ToolName) {
  assertToolAllowed(ctx.agent, tool);
  if (ctx.callsMade.count >= ctx.maxCalls) {
    throw new Error(`Tool budget exceeded for agent "${ctx.agent}" (${ctx.maxCalls} max).`);
  }
  ctx.callsMade.count += 1;
}

/** Controlled allowlisted tool facade — no arbitrary shell or unrestricted HTTP access. */
export const controlledTools = {
  async webSearch(ctx: ToolContext, query: string, maxResults = 5) {
    consume(ctx, "web_search");
    return searchWebTavily(query, maxResults);
  },
  async placesSearch(ctx: ToolContext, query: string, maxResults = 6) {
    consume(ctx, "places_search");
    return searchPlaces(query, maxResults);
  },
  async computeRoute(ctx: ToolContext, origin: string, destination: string, mode: "DRIVE" | "TRANSIT" | "WALK" = "DRIVE") {
    consume(ctx, "compute_route");
    return computeRoute(origin, destination, mode);
  },
  async weatherLookup(ctx: ToolContext, city: string, departureDate: string) {
    consume(ctx, "weather_lookup");
    return fetchWeatherForecast(city, departureDate);
  },
  async currencyRate(ctx: ToolContext, from: string, to: string) {
    consume(ctx, "currency_rate");
    return getExchangeRate(from, to);
  },
  async amadeusHotels(ctx: ToolContext, cityCode: string) {
    consume(ctx, "amadeus_hotels");
    return searchAmadeusHotelsByCity(cityCode);
  },
  async amadeusFlights(
    ctx: ToolContext,
    params: { originCode: string; destinationCode: string; departureDate: string; adults: number; currency: string },
  ) {
    consume(ctx, "amadeus_flights");
    return searchAmadeusFlights(params);
  },
};
