/**
 * Menu routes — read menu + categories for a store. The kiosk and menu boards
 * consume these; the admin's menu manager writes them (write routes land here
 * as the builder grows).
 */
import { and, asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { categories, menuItems } from "../db/schema.js";

const storeParams = z.object({ storeId: z.string().min(1) });

export async function menuRoutes(app: FastifyInstance) {
  // Full menu (categories + items) for a store — the shape the kiosk renders.
  app.get("/:storeId", async (request) => {
    const { storeId } = storeParams.parse(request.params);
    const db = getDb();
    const cats = await db.query.categories.findMany({
      where: and(eq(categories.storeId, storeId), eq(categories.isActive, true)),
      orderBy: asc(categories.sortOrder),
    });
    const items = await db.query.menuItems.findMany({
      where: and(eq(menuItems.storeId, storeId), eq(menuItems.isActive, true)),
      orderBy: asc(menuItems.sortOrder),
    });
    return {
      storeId,
      categories: cats.map((c) => ({
        id: c.id,
        name: c.name,
        items: items
          .filter((i) => i.categoryId === c.id)
          .map((i) => ({
            id: i.id,
            name: i.name,
            description: i.description,
            price: i.price,
            imageUrl: i.imageUrl,
            dietaryTags: safeJson<string[]>(i.dietaryTags as string, []),
            modifiers: safeJson<unknown[]>(i.modifiers as string, []),
          })),
      })),
    };
  });
}

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
