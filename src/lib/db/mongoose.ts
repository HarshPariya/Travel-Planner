import mongoose, { type ClientSession } from "mongoose";
import { getEnv } from "@/lib/env";
import { resolveMongoUri } from "./dns";

const globalForMongoose = globalThis as typeof globalThis & {
  _mongooseConn?: { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
};

const cache = (globalForMongoose._mongooseConn ??= { conn: null, promise: null });

export async function connectDb(): Promise<typeof mongoose> {
  const rawUri = getEnv().MONGODB_URI;
  if (!rawUri) {
    throw new Error("MONGODB_URI is not configured. Add it to .env to enable database access.");
  }
  if (cache.conn && mongoose.connection.readyState === 1) return cache.conn;
  if (!cache.promise) {
    cache.promise = resolveMongoUri(rawUri).then((uri) =>
      mongoose.connect(uri, {
        dbName: getEnv().MONGODB_DB_NAME,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5_000,
        bufferCommands: false,
      }),
    );
  }
  try {
    cache.conn = await cache.promise;
    return cache.conn;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
}

/** Execute multi-document writes inside a MongoDB transaction when supported (Atlas / replica set). */
export async function withTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
  await connectDb();
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
