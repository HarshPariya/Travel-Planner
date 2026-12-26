import { assertSafeOutboundUrl } from "@/lib/security/sanitize";

export interface SafeFetchOptions extends RequestInit {
  allowedHosts: readonly string[];
  timeoutMs?: number;
  retries?: number;
  maxBytes?: number;
}

/** Outbound HTTP wrapper enforcing HTTPS, host allowlist (SSRF defense), timeout, size cap, and backoff retries. */
export async function safeFetchJson<T>(url: string, opts: SafeFetchOptions): Promise<T> {
  const safeUrl = assertSafeOutboundUrl(url, opts.allowedHosts);
  const timeoutMs = opts.timeoutMs ?? 12_000;
  const retries = opts.retries ?? 2;
  const maxBytes = opts.maxBytes ?? 512_000;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(safeUrl, {
        ...opts,
        signal: controller.signal,
        redirect: "error",
      });
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
        continue;
      }
      if (!res.ok) {
        throw new Error(`Upstream ${safeUrl.hostname} returned HTTP ${res.status}`);
      }
      const text = await res.text();
      if (text.length > maxBytes) {
        throw new Error(`Upstream ${safeUrl.hostname} response exceeded size limit.`);
      }
      return JSON.parse(text) as T;
    } catch (err) {
      lastError = err;
      if (attempt < retries && (err instanceof TypeError || (err instanceof Error && err.name === "AbortError"))) {
        await new Promise((r) => setTimeout(r, 350 * 2 ** attempt));
        continue;
      }
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("External request failed.");
}
