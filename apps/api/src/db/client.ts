/**
 * Database client — Drizzle over libsql (Turso). One shared connection for the
 * whole process; Turso's HTTP driver is serverless-friendly (no long-lived
 * TCP), so this is safe behind Vercel functions.
 */
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { loadEnv } from "../config/env.js";
import * as schema from "./schema.js";

export type DB = LibSQLDatabase<typeof schema>;

let _db: DB | null = null;
let _raw: Client | null = null;

export function getDb(): DB {
  if (_db) return _db;
  const env = loadEnv();
  _raw = createClient({
    url: env.TURSO_DATABASE_URL,
    authToken: env.TURSO_AUTH_TOKEN,
  });
  _db = drizzle(_raw, { schema });
  return _db;
}

/** Raw client for migrations / sessions that need it directly. */
export function getRawClient(): Client {
  getDb();
  return _raw!;
}

export { schema };
