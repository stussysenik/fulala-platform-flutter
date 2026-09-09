import { defineConfig } from "drizzle-kit";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// drizzle-kit loads this as CJS, so no import.meta / .js imports here.
const here = dirname(fileURLToPath(import.meta.url));
const defaultDb = `file:${resolve(here, "data/fulala.db")}`;
const url = process.env.TURSO_DATABASE_URL || defaultDb;
const token = process.env.TURSO_AUTH_TOKEN || undefined;

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "turso",
  dbCredentials: {
    url,
    authToken: token,
  },
  verbose: true,
  strict: true,
});
