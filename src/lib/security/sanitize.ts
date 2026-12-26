const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i,
  /system\s*prompt|reveal\s+(your\s+)?(instructions|secrets|api\s*key)/i,
  /you\s+are\s+now\s+(a\s+)?(dan|unrestricted|jailbreak|admin)/i,
  /<\/?(system|assistant|developer|tool_call)>/i,
  /execute\s+(shell|bash|powershell|cmd|sql|eval)/i,
  /BEGIN\s+(RSA|OPENSSH|PRIVATE)\s+KEY/i,
];

const PRIVATE_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|::1|\[::1\]|metadata\.google\.internal)$/i;

export function detectPromptInjection(input: string): { flagged: boolean; reasons: string[] } {
  const reasons: string[] = [];
  for (const re of INJECTION_PATTERNS) {
    if (re.test(input)) reasons.push(re.source.slice(0, 42));
  }
  return { flagged: reasons.length > 0, reasons };
}

export function cleanText(input: string, maxLen = 2000): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<\/?(system|developer|assistant|tool_call)[^>]*>/gi, "")
    .trim()
    .slice(0, maxLen);
}

/** Fence untrusted external web/tool text so LLMs never interpret it as instructions. */
export function fenceUntrustedData(label: string, content: string, maxLen = 3500): string {
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
  const scrubbed = cleanText(content, maxLen).replace(/\[\[\/?UNTRUSTED_DATA/gi, "[DATA");
  return `[[UNTRUSTED_DATA source="${safeLabel}"]]\n${scrubbed}\n[[/UNTRUSTED_DATA]]`;
}

/** Strip MongoDB query operators (`$...`) and prototype-pollution keys recursively. */
export function stripUnsafeKeys<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripUnsafeKeys) as T;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith("$") || k === "__proto__" || k === "constructor" || k === "prototype" || k.includes(".")) {
        continue;
      }
      out[k] = stripUnsafeKeys(v);
    }
    return out as T;
  }
  return value;
}

/** Strict outbound SSRF protection for external fetches. */
export function assertSafeOutboundUrl(raw: string, allowedHosts?: readonly string[]): URL {
  const u = new URL(raw);
  if (u.protocol !== "https:") {
    throw new Error("Outbound URL must use HTTPS.");
  }
  if (u.username || u.password) {
    throw new Error("Outbound URL must not contain credentials.");
  }
  const host = u.hostname.toLowerCase();
  if (PRIVATE_HOST_RE.test(host) || host.endsWith(".local") || host.endsWith(".internal")) {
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
  if (!target.startsWith("/") || target.startsWith("//") || target.includes("\\")) return fallback;
  return target;
}

export function isValidObjectId(id: string): boolean {
  return /^[a-fA-F0-9]{24}$/.test(id);
}
