export function formatMoney(amount: number, currency = "USD") {
  const safeCode = /^[A-Z]{3}$/.test(currency) ? currency : "USD";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: safeCode,
      maximumFractionDigits: 0,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${safeCode} ${Math.round(amount)}`;
  }
}

export function formatDate(input: string | Date) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "TBD";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export function daysBetween(start: string | Date, end?: string | Date | null) {
  if (!end) return 1;
  const a = start instanceof Date ? start : new Date(start);
  const b = end instanceof Date ? end : new Date(end);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 1;
  const diff = Math.round((b.getTime() - a.getTime()) / 86_400_000);
  return Math.max(1, Math.min(30, diff + 1));
}

export function formatDurationMinutes(minutes: number) {
  if (!Number.isFinite(minutes) || minutes <= 0) return "—";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function titleCasePlace(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((w) => (w.length <= 2 ? w.toLowerCase() === "of" || w.toLowerCase() === "in" ? w.toLowerCase() : w.toUpperCase() === w ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ");
}

export function safeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

const INTERNAL_PROVIDER_RE = /\b(tavily|groq|openai|langgraph|langchain|llm|curated recommendation|web travel research|travel web research|ai research|groq estimate)\b/i;

/** Returns a consumer-safe external website name (never leaks internal AI or search tool brands). */
export function displayProvider(provider?: string | null, url?: string | null): string {
  const safe = safeExternalUrl(url);
  if (safe) {
    try {
      const host = new URL(safe).hostname.replace(/^www\./, "");
      if (host && !INTERNAL_PROVIDER_RE.test(host)) return host;
    } catch {
      // fall through
    }
  }
  const clean = (provider ?? "").trim();
  if (!clean || INTERNAL_PROVIDER_RE.test(clean)) return "Travel Website";
  return clean;
}

/** Removes scraped SEO junk like "BOOK Goa Resort", "| Official Site", "- 2026 Deals" from property names. */
export function cleanHotelName(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/\s*(\||–|—)\s*.*$/, "")
    .replace(/\b(BOOK\s+NOW|BOOK\s+[A-Z][\w\s]{0,30}|OFFICIAL\s+SITE|BEST\s+PRICE|UPDATED\s+\d{4}|TOP\s+\d+)\b/g, "")
    .replace(/\bbook\s+(now|online|direct)\b.*$/i, "")
    .replace(/\s+-\s+(prices?|reviews?|deals?|booking).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Formats "09:30" + 90 min → "09:30 – 11:00". */
export function formatTimeRange(startHHMM: string, durationMinutes: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec((startHHMM ?? "").trim());
  if (!match) return startHHMM || "Flexible";
  const startH = Number(match[1]);
  const startM = Number(match[2]);
  if (startH > 23 || startM > 59) return startHHMM;
  const totalStart = startH * 60 + startM;
  const totalEnd = (totalStart + Math.max(15, Math.round(durationMinutes || 60))) % (24 * 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(startH)}:${pad(startM)} – ${pad(Math.floor(totalEnd / 60))}:${pad(totalEnd % 60)}`;
}
