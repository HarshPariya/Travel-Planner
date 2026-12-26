import { getEnv } from "@/lib/env";
import { safeFetchJson } from "./http";

export interface WeatherSummary {
  location: string;
  dataKind: "forecast" | "seasonal_estimate" | "unavailable";
  summary: string;
  tempMinC?: number;
  tempMaxC?: number;
  conditions: Array<{ date: string; summary: string; tempC: number; rainChance?: number }>;
  source: string;
  retrievedAt: string;
}

const WEATHER_HOSTS = ["api.openweathermap.org"] as const;

export function isWeatherConfigured(): boolean {
  return Boolean(getEnv().OPENWEATHER_API_KEY);
}

/** Fetches 5-day OpenWeatherMap forecast when configured; clearly flags beyond-horizon trips as seasonal. */
export async function fetchWeatherForecast(city: string, departureDate: string): Promise<WeatherSummary> {
  const key = getEnv().OPENWEATHER_API_KEY;
  const retrievedAt = new Date().toISOString();
  if (!key) {
    return {
      location: city,
      dataKind: "unavailable",
      summary: "OPENWEATHER_API_KEY not configured — live weather forecast unavailable.",
      conditions: [],
      source: "openweather",
      retrievedAt,
    };
  }

  const daysAhead = (new Date(departureDate).getTime() - Date.now()) / 86_400_000;
  if (daysAhead > 5) {
    return {
      location: city,
      dataKind: "seasonal_estimate",
      summary: `Departure is ${Math.round(daysAhead)} days out (beyond the 5-day live forecast window); review seasonal norms closer to travel.`,
      conditions: [],
      source: "openweather",
      retrievedAt,
    };
  }

  const url = `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(city)}&units=metric&cnt=16&appid=${encodeURIComponent(key)}`;
  const data = await safeFetchJson<{
    list?: Array<{ dt_txt: string; main: { temp: number }; weather: Array<{ description: string }>; pop?: number }>;
  }>(url, { allowedHosts: WEATHER_HOSTS });

  const items = (data.list ?? []).slice(0, 8).map((x) => ({
    date: x.dt_txt,
    summary: x.weather[0]?.description ?? "Clear",
    tempC: Math.round(x.main.temp),
    rainChance: Math.round((x.pop ?? 0) * 100),
  }));

  const temps = items.map((i) => i.tempC);
  return {
    location: city,
    dataKind: "forecast",
    summary: items.length
      ? `Live 5-day forecast retrieved for ${city}.`
      : `No forecast windows returned for ${city}.`,
    tempMinC: temps.length ? Math.min(...temps) : undefined,
    tempMaxC: temps.length ? Math.max(...temps) : undefined,
    conditions: items,
    source: "OpenWeatherMap",
    retrievedAt,
  };
}
