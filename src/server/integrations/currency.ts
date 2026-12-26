import { safeFetchJson } from "./http";

const FX_HOSTS = ["api.frankfurter.dev"] as const;

export interface CurrencyConversion {
  from: string;
  to: string;
  rate: number;
  retrievedAt: string;
  source: string;
  isEstimate: true;
}

/** Public ECB reference rates via Frankfurter (no key required). Always labeled as estimated reference rate. */
export async function getExchangeRate(from: string, to: string): Promise<CurrencyConversion | null> {
  const f = from.toUpperCase();
  const t = to.toUpperCase();
  if (f === t) {
    return { from: f, to: t, rate: 1, retrievedAt: new Date().toISOString(), source: "identity", isEstimate: true };
  }
  try {
    const res = await safeFetchJson<{ rates?: Record<string, number>; date?: string }>(
      `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(f)}&symbols=${encodeURIComponent(t)}`,
      { allowedHosts: FX_HOSTS, timeoutMs: 5_000, retries: 1 },
    );
    const rate = res.rates?.[t];
    if (!rate || !Number.isFinite(rate)) return null;
    return {
      from: f,
      to: t,
      rate,
      retrievedAt: res.date ? `${res.date}T00:00:00.000Z` : new Date().toISOString(),
      source: "Frankfurter (ECB reference rate)",
      isEstimate: true,
    };
  } catch {
    return null;
  }
}
