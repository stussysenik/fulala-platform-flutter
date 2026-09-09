/**
 * Seed — a demo store with categories, items, a table, and a screen registry.
 * Run with `pnpm db:seed`. Idempotent-ish: safe to re-run on a fresh DB.
 */
import { eq } from "drizzle-orm";
import { getDb } from "./client.js";
import { categories, diningTables, menuItems, screenRegistry, stores } from "./schema.js";

const STORE_ID = "store_demo";

async function main() {
  const db = getDb();

  await db.insert(stores).values({
    id: STORE_ID,
    name: "Fulala Demo",
    slug: "fulala-demo",
    timezone: "Europe/Prague",
    currency: "CZK",
    isActive: true,
    settings: "{}",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }).onConflictDoNothing();

  const noodles = crypto.randomUUID();
  const dumplings = crypto.randomUUID();
  await db.insert(categories).values([
    { id: noodles, storeId: STORE_ID, name: "Noodles", sortOrder: 0, isActive: true, createdAt: Date.now() },
    { id: dumplings, storeId: STORE_ID, name: "Dumplings", sortOrder: 1, isActive: true, createdAt: Date.now() },
  ]).onConflictDoNothing();

  await db.insert(menuItems).values([
    { id: crypto.randomUUID(), storeId: STORE_ID, categoryId: noodles, name: "Lanzhou Beef Noodles", description: "Hand-pulled in clear bone broth", price: 169, dietaryTags: "[]", modifiers: "[]", isActive: true, sortOrder: 0, createdAt: Date.now(), updatedAt: Date.now() },
    { id: crypto.randomUUID(), storeId: STORE_ID, categoryId: noodles, name: "Dan Dan Noodles", description: "Spicy Sichuan sesame", price: 149, dietaryTags: "[]", modifiers: "[]", isActive: true, sortOrder: 1, createdAt: Date.now(), updatedAt: Date.now() },
    { id: crypto.randomUUID(), storeId: STORE_ID, categoryId: dumplings, name: "Pork & Chive Dumplings", description: "12 pcs, pan-fried", price: 139, dietaryTags: "[]", modifiers: "[]", isActive: true, sortOrder: 0, createdAt: Date.now(), updatedAt: Date.now() },
  ]).onConflictDoNothing();

  await db.insert(diningTables).values({ id: "table_1", storeId: STORE_ID, label: "T1", seats: 4, status: "free", createdAt: Date.now(), updatedAt: Date.now() }).onConflictDoNothing();

  await db.insert(screenRegistry).values([
    { slug: "tv-noodles", storeId: STORE_ID, title: "Noodles", subtitle: "Hand-pulled fresh", defaultCategory: "noodles", isTvScreen: true, archived: false, createdAt: Date.now() },
    { slug: "tv-dumplings", storeId: STORE_ID, title: "Dumplings", subtitle: "Steamed & fried", defaultCategory: "dumplings", isTvScreen: true, archived: false, createdAt: Date.now() },
  ]).onConflictDoNothing();

  console.log("✓ seed complete (store: fulala-demo)");
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
