import dns from "node:dns";

/**
 * Resolves `mongodb+srv://` URIs safely when Node's local c-ares DNS defaults to loopback (127.0.0.1)
 * and refuses SRV lookups (`querySrv ECONNREFUSED`), e.g. on Windows laptops or mobile hotspots.
 * Leaves non-loopback cloud/Linux/corporate resolvers completely untouched.
 */
export function ensureSrvDnsIfLoopback() {
  try {
    const servers = dns.getServers();
    if (servers.length > 0 && servers.every((s) => s === "127.0.0.1" || s === "::1")) {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
    }
  } catch {
    // Keep runtime defaults if dns.setServers is restricted
  }
}

/**
 * If a `mongodb+srv://` URI still hits `ECONNREFUSED` on local DNS, expand it into a direct
 * `mongodb://` seed-list URI via an isolated public Resolver (never logs or leaks credentials).
 */
export async function resolveMongoUri(uri: string): Promise<string> {
  ensureSrvDnsIfLoopback();
  if (!uri.startsWith("mongodb+srv://")) return uri;

  const parsed = new URL(uri.replace("mongodb+srv://", "https://"));
  const host = parsed.hostname;
  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${host}`);
    return uri;
  } catch {
    const resolver = new dns.promises.Resolver();
    resolver.setServers(["8.8.8.8", "1.1.1.1"]);
    const records = await resolver.resolveSrv(`_mongodb._tcp.${host}`);
    if (!records.length) return uri;

    const hosts = records
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((r) => `${r.name}:${r.port}`)
      .join(",");

    const params = new URLSearchParams(parsed.search);
    if (!params.has("tls") && !params.has("ssl")) params.set("tls", "true");
    try {
      const txtRows = await resolver.resolveTxt(host);
      const merged = txtRows.map((row) => row.join("")).join("&");
      for (const [k, v] of new URLSearchParams(merged)) {
        if (!params.has(k)) params.set(k, v);
      }
    } catch {
      // Optional TXT record fallback
    }

    const auth = parsed.username
      ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ""}@`
      : "";
    const pathname = parsed.pathname || "/";
    return `mongodb://${auth}${hosts}${pathname}?${params.toString()}`;
  }
}
