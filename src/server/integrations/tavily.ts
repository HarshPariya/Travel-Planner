import { getEnv } from "@/lib/env";
import { cleanText } from "@/lib/security/sanitize";
import { safeExternalUrl } from "@/lib/utils/format";
import { safeFetchJson } from "./http";

export interface WebSearchResult {
  title: string;
  url: string;
  domain: string;
  snippet: string;
  score: number;
  retrievedAt: string;
  provider: "tavily";
}

interface TavilyResponse {
  results?: Array<{ title?: string; url?: string; content?: string; score?: number }>;
}

const TAVILY_HOSTS = ["api.tavily.com"] as const;

export function isTavilyConfigured(): boolean {
  return Boolean(getEnv().TAVILY_API_KEY);
}

/** Live web research via Tavily with deduplication, URL validation, and timestamps. */
export async function searchWebTavily(query: string, maxResults = 6): Promise<{
  results: WebSearchResult[];
  status: "live_verified" | "not_verified";
  note?: string;
}> {
  const key = getEnv().TAVILY_API_KEY;
  if (!key) {
    return {
      results: [],
      status: "not_verified",
      note: "TAVILY_API_KEY not configured — live web search skipped.",
    };
  }

  const data = await safeFetchJson<TavilyResponse>("https://api.tavily.com/search", {
    method: "POST",
    allowedHosts: TAVILY_HOSTS,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query: cleanText(query, 320),
      search_depth: "basic",
      max_results: Math.min(10, Math.max(1, maxResults)),
      include_answer: false,
    }),
  });

  const seen = new Set<string>();
  const retrievedAt = new Date().toISOString();
  const results: WebSearchResult[] = [];

  for (const item of data.results ?? []) {
    const safeUrl = safeExternalUrl(item.url);
    if (!safeUrl || seen.has(safeUrl)) continue;
    seen.add(safeUrl);
    const domain = new URL(safeUrl).hostname.replace(/^www\./, "");
    results.push({
      title: cleanText(item.title ?? domain, 160),
      url: safeUrl,
      domain,
      snippet: cleanText(item.content ?? "", 500),
      score: Number(item.score ?? 0),
      retrievedAt,
      provider: "tavily",
    });
  }

  return { results, status: results.length ? "live_verified" : "not_verified" };
}
