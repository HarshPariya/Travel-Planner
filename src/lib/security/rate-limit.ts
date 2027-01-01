import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { getEnv } from "@/lib/env";

interface Bucket {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, Bucket>();
const upstashLimiters = new Map<string, Ratelimit>();
let upstashRedis: Redis | null | undefined;

function getUpstashLimiter(limit: number, windowMs: number): Ratelimit | null {
  if (upstashRedis === undefined) {
    const env = getEnv();
    upstashRedis =
      env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
        ? new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN })
        : null;
  }
  if (!upstashRedis) return null;

  const windowSec = Math.max(1, Math.round(windowMs / 1000));
  const cacheKey = `${limit}:${windowSec}`;
  let limiter = upstashLimiters.get(cacheKey);
  if (!limiter) {
    limiter = new Ratelimit({
      redis: upstashRedis,
      limiter: Ratelimit.slidingWindow(limit, `${windowSec} s`),
      prefix: `meridian:rl:${cacheKey}`,
    });
    upstashLimiters.set(cacheKey, limiter);
  }
  return limiter;
}

export async function checkRateLimit(key: string, limit = 30, windowMs = 60_000) {
  const upstash = getUpstashLimiter(limit, windowMs);
  if (upstash) {
    const res = await upstash.limit(key);
    return { allowed: res.success, remaining: res.remaining, resetAt: res.reset };
  }

  const now = Date.now();
  if (memoryBuckets.size > 5_000) {
    for (const [k, v] of memoryBuckets) if (v.resetAt <= now) memoryBuckets.delete(k);
  }
  const current = memoryBuckets.get(key);
  if (!current || current.resetAt <= now) {
    const next = { count: 1, resetAt: now + windowMs };
    memoryBuckets.set(key, next);
    return { allowed: true, remaining: limit - 1, resetAt: next.resetAt };
  }
  if (current.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: current.resetAt };
  }
  current.count += 1;
  return { allowed: true, remaining: limit - current.count, resetAt: current.resetAt };
}

export function clientIp(req: Request): string {
  return (
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
