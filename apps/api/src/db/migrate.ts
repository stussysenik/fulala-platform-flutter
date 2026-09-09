/**
 * Migration runner — applies the Drizzle-generated SQL migrations to Turso.
 * Run with `pnpm db:migrate`. In dev, `db:push` (schema-first) is usually
 * enough; this is the explicit-migration path for production deploys.
 */
import { migrate } from "drizzle-orm/libsql/migrator";
import { getDb } from "./client.js";

async function main() {
  const db = getDb();
  await migrate(db, { migrationsFolder: "../../drizzle" });
  console.log("✓ migrations applied");
  process.exit(0);
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
