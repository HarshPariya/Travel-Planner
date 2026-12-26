import { z } from "zod";

const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.preprocess(emptyToUndefined, z.enum(["development", "staging", "production"]).default("development")),
  NEXT_PUBLIC_APP_URL: z.preprocess(emptyToUndefined, z.string().url().default("http://localhost:3000")),
  QUEUE_PROVIDER: z.preprocess(emptyToUndefined, z.enum(["mongodb", "external"]).default("mongodb")),
  QUEUE_CONNECTION_URL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  WORKER_CONCURRENCY: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(16).default(2)),
  AGENT_MAX_STEPS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(4).max(40).default(16)),
  AGENT_MAX_TOOL_CALLS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(15).default(5)),
  AGENT_RUN_TIMEOUT_MS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(15_000).max(300_000).default(120_000)),
  AGENT_DAILY_RUN_LIMIT: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(200).default(10)),
  PROVIDER_REQUEST_TIMEOUT_MS: z.preprocess(emptyToUndefined, z.coerce.number().int().min(2_000).max(45_000).default(12_000)),
  MONGODB_URI: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  MONGODB_DB_NAME: z.preprocess(emptyToUndefined, z.string().min(1).default("meridian_travel")),
  AUTH_SECRET: z.preprocess(emptyToUndefined, z.string().min(16).optional()),
  AUTH_GOOGLE_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  AUTH_GOOGLE_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  GROQ_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  GROQ_MODEL: z.preprocess(emptyToUndefined, z.string().min(1).default("openai/gpt-oss-120b")),
  TAVILY_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  GOOGLE_MAPS_SERVER_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  OPENWEATHER_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  AMADEUS_CLIENT_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  AMADEUS_CLIENT_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  AMADEUS_ENV: z.preprocess(emptyToUndefined, z.enum(["test", "production"]).default("test")),
  UPSTASH_REDIS_REST_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  UPSTASH_REDIS_REST_TOKEN: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  APP_ENCRYPTION_KEY: z.preprocess(emptyToUndefined, z.string().min(16).optional()),
  CRON_SECRET: z.preprocess(emptyToUndefined, z.string().min(16).optional()),
  LANGSMITH_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  LANGSMITH_TRACING: z.preprocess(emptyToUndefined, z.enum(["true", "false"]).default("false")),
  LANGSMITH_PROJECT: z.preprocess(emptyToUndefined, z.string().default("agentic-travel-planner")),
  SENTRY_DSN: z.preprocess(emptyToUndefined, z.string().optional()),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("Server environment variables cannot be accessed in browser code.");
  }
  if (cachedEnv && process.env.NODE_ENV !== "test") return cachedEnv;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const keys = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid environment configuration for: ${keys}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getIntegrationStatus() {
  const e = getEnv();
  return {
    mongodb: Boolean(e.MONGODB_URI),
    googleAuth: Boolean(e.AUTH_SECRET && e.AUTH_GOOGLE_ID && e.AUTH_GOOGLE_SECRET),
    groq: Boolean(e.GROQ_API_KEY),
    tavily: Boolean(e.TAVILY_API_KEY),
    googleMapsBrowser: Boolean(e.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY),
    googleMapsServer: Boolean(e.GOOGLE_MAPS_SERVER_API_KEY),
    openWeather: Boolean(e.OPENWEATHER_API_KEY),
    amadeus: Boolean(e.AMADEUS_CLIENT_ID && e.AMADEUS_CLIENT_SECRET),
    upstashRateLimit: Boolean(e.UPSTASH_REDIS_REST_URL && e.UPSTASH_REDIS_REST_TOKEN),
    encryption: Boolean(e.APP_ENCRYPTION_KEY),
    cron: Boolean(e.CRON_SECRET),
    langsmith: Boolean(e.LANGSMITH_API_KEY && e.LANGSMITH_TRACING === "true"),
  };
}
