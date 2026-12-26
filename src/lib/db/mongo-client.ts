import { MongoClient, ServerApiVersion } from "mongodb";
import { getEnv } from "@/lib/env";
import { resolveMongoUri } from "./dns";

const globalForMongo = globalThis as typeof globalThis & {
  _mongoClientPromise?: Promise<MongoClient>;
};

export function isMongoConfigured(): boolean {
  return Boolean(getEnv().MONGODB_URI);
}

/** Shared singleton MongoClient with lazy SRV fallback and retry-safe rejection clearing. */
export function getMongoClientPromise(): Promise<MongoClient> {
  const rawUri = getEnv().MONGODB_URI;
  if (!rawUri) {
    throw new Error("MONGODB_URI is not configured. Add it to .env to enable persistence.");
  }
  if (!globalForMongo._mongoClientPromise) {
    const p = resolveMongoUri(rawUri).then((uri) => {
      const client = new MongoClient(uri, {
        serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true },
        maxPoolSize: 10,
        minPoolSize: 1,
        serverSelectionTimeoutMS: 5_000,
      });
      return client.connect();
    });
    // Never cache a permanently rejected promise (prevents poisoning dev server after transient DNS/IP errors)
    p.catch((err) => {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("alert number 80") || msg.includes("tlsv1 alert internal error")) {
        console.warn(
          "[mongodb] TLS handshake rejected by Atlas (SSL alert 80). Whitelist your current IP in MongoDB Atlas -> Network Access.",
        );
      }
      if (globalForMongo._mongoClientPromise === p) {
        globalForMongo._mongoClientPromise = undefined;
      }
    });
    globalForMongo._mongoClientPromise = p;
  }
  return globalForMongo._mongoClientPromise;
}

export async function getMongoDb() {
  const client = await getMongoClientPromise();
  return client.db(getEnv().MONGODB_DB_NAME);
}
