/**
 * Environment — validated once at startup. No `process.env` scattered through
 * the codebase; everything flows through this typed object.
 *
 * In dev, loads `apps/api/.env.local` so the file-based DB and placeholder
 * Stripe keys work without manual `export`. In prod (Vercel) the platform
 * injects real env vars, so the file is skipped.
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

function loadDotEnv() {
  // Only load the file when running locally (tsx/node from the api package).
  if (process.env.TURSO_DATABASE_URL) return; // prod: platform already set vars
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    const envPath = resolve(here, "../../.env.local");
    const raw = readFileSync(envPath, "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!(key in process.env)) process.env[key] = val;
    }
  } catch {
    // No .env.local — rely on process.env (Vercel, docker, etc.)
  }
}

loadDotEnv();

// Local file DBs (file:...) don't need an auth token; Turso (libsql://) does.
// The validator adapts: token is required only for remote URLs.
const baseSchema = z.object({
  TURSO_DATABASE_URL: z.string().min(1),
  TURSO_AUTH_TOKEN: z.string().optional().default(""),
  STRIPE_SECRET_KEY: z.string().min(1),
  STRIPE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().min(1).optional(),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  API_BASE_URL: z.string().url().default("http://localhost:3000"),
});

const schema = baseSchema.superRefine((val, ctx) => {
  const isRemote = val.TURSO_DATABASE_URL.startsWith("libsql://");
  if (isRemote && !val.TURSO_AUTH_TOKEN) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["TURSO_AUTH_TOKEN"],
      message: "TURSO_AUTH_TOKEN is required for remote (libsql://) databases" });
  }
  if (!val.TURSO_DATABASE_URL.startsWith("file:") && !val.TURSO_DATABASE_URL.startsWith("libsql://")) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["TURSO_DATABASE_URL"],
      message: "TURSO_DATABASE_URL must start with file: or libsql://" });
  }
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

/** Test helper — bypass the cache. */
export function __resetEnvForTests() {
  cached = null;
}
