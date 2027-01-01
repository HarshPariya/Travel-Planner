const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const INJECTION_PATTERNS = [
  /(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions|prompts|rules|guidelines)/i,
  /(?:system\s*prompt|developer\s*mode|(?:reveal|print|dump|leak|show)\s+(?:your\s+)?(?:instructions|prompt|secrets?|api[_\s-]?keys?|env|tokens?))/i,
  /(?:you\s+are\s+now|act\s+as|pretend\s+(?:to\s+be|you\s+are))\s+(?:a\s+|an\s+)?(?:dan|unrestricted|jailbreak|admin|root|developer)/i,
  /<\/?(?:system|assistant|developer|tool_call)\b[^>]*>/i,
  /(?:execute|run)\s+(?:shell|bash|powershell|cmd|sql|eval|code)/i,
  /\bprocess\.env\b/i,
  /BEGIN\s+(?:RSA|OPENSSH|EC|PRIVATE)\s+KEY/i,
];

const SECRET_PATTERNS: readonly RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\bmongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi,
  /\bgsk_[A-Za-z0-9_-]{16,}/g,
  /\btvly-[A-Za-z0-9_-]{12,}/g,
  /\bAIza[A-Za-z0-9_-]{20,}/g,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
];

const PRIVATE_IPV4_RE =
  /^(?:0\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+|127\.\d+\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+|198\.1[89]\.\d+\.\d+)$/;

const PRIVATE_IPV6_RE = /^(?:::|::1|::ffff:.+|f[cd][0-9a-f]{0,2}:.*|fe[89ab][0-9a-f]:.*)$/i;

const PRIVATE_HOST_NAMES = new Set(["localhost", "metadata.google.internal", "metadata.internal"]);

function normalizeForInspection(input: string): string {
  return input.normalize("NFKC").replace(ZERO_WIDTH_RE, "");
}

export function detectPromptInjection(input: string): { flagged: boolean; reasons: string[] } {
  const normalized = normalizeForInspection(input);
  const reasons: string[] = [];
  for (const re of INJECTION_PATTERNS) {
    if (re.test(normalized)) reasons.push(re.source.slice(0, 42));
  }
  return { flagged: reasons.length > 0, reasons };
}

export function redactSecrets(input: string): string {
  let out = input;
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, "[REDACTED]");
  }
  return out;
}

export function cleanText(input: string, maxLen = 2000): string {
  return input
    .replace(ZERO_WIDTH_RE, "")
    .replace(CONTROL_CHARS_RE, "")
    .replace(/<\/?(?:system|developer|assistant|tool_call)[^>]*>/gi, "")
    .trim()
    .slice(0, maxLen);
}

/** Fence untrusted external web/tool/user text so LLMs treat it strictly as data. */
export function fenceUntrustedData(label: string, content: string, maxLen = 3500): string {
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
  const scrubbed = cleanText(content, maxLen).replace(/\[\[\/?UNTRUSTED_DATA/gi, "[DATA");
  return `[[UNTRUSTED_DATA source="${safeLabel}"]]\n${scrubbed}\n[[/UNTRUSTED_DATA]]`;
}

/** Strip MongoDB query operators (`$...`), dotted keys, and prototype-pollution keys with depth cap. */
export function stripUnsafeKeys<T>(value: T, depth = 0): T {
  if (depth > 12) throw new RangeError("Input nesting depth exceeded.");
  if (Array.isArray(value)) return value.map((item) => stripUnsafeKeys(item, depth + 1)) as T;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith("$") || k === "__proto__" || k === "constructor" || k === "prototype" || k.includes(".")) {
        continue;
      }
      out[k] = stripUnsafeKeys(v, depth + 1);
    }
    return out as T;
  }
  return value;
}

/** Strict outbound SSRF protection for external fetches (HTTPS-only, IPv4/IPv6 private ranges blocked). */
export function assertSafeOutboundUrl(raw: string, allowedHosts?: readonly string[]): URL {
  const u = new URL(raw);
  if (u.protocol !== "https:") throw new Error("Outbound URL must use HTTPS.");
  if (u.username || u.password) throw new Error("Outbound URL must not contain credentials.");

  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    PRIVATE_HOST_NAMES.has(host) ||
    PRIVATE_IPV4_RE.test(host) ||
    PRIVATE_IPV6_RE.test(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    throw new Error("Blocked private or internal host.");
  }
  if (allowedHosts && !allowedHosts.some((h) => host === h || host.endsWith(`.${h}`))) {
    throw new Error(`Host "${host}" is not in the integration allowlist.`);
  }
  return u;
}

/** Validate safe same-origin redirect targets to prevent open redirects. */
export function safeRelativeRedirect(target: string | null | undefined, fallback = "/dashboard"): string {
  if (!target || typeof target !== "string") return fallback;
  if (CONTROL_CHARS_RE.test(target) || ZERO_WIDTH_RE.test(target)) return fallback;
  if (!target.startsWith("/") || target.startsWith("//") || target.includes("\\")) return fallback;
  try {
    const parsed = new URL(target, "https://local.invalid");
    if (parsed.origin !== "https://local.invalid") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function isValidObjectId(id: string): boolean {
  return /^[a-fA-F0-9]{24}$/.test(id);
}
