/**
 * Order routes — create and read orders. The kiosk submits orders here; the KDS
 * and admin read them. State transitions (confirmed → preparing → ready →
 * served) are the kitchen's job and will be patched in as the KDS grows.
 */
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { orders } from "../db/schema.js";
import { apiError, err, ok, type Result } from "../lib/result.js";

const createOrderBody = z.object({
  storeId: z.string().min(1),
  tableId: z.string().min(1).optional(),
  sessionId: z.string().min(1).optional(),
  customerName: z.string().optional(),
  items: z.array(z.object({
    menuItemId: z.string(),
    name: z.string(),
    quantity: z.number().int().positive(),
    unitPrice: z.number().nonnegative(),
    modifiers: z.array(z.string()).optional(),
  })).min(1),
});

export async function orderRoutes(app: FastifyInstance) {
  // Create an order — the kiosk's submit.
  app.post("/", async (request, reply) => {
    const body = createOrderBody.parse(request.body);
    const db = getDb();
    const subtotal = body.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    const tax = Math.round(subtotal * 0.15 * 100) / 100; // 15% example
    const total = Math.round((subtotal + tax) * 100) / 100;

    const [order] = await db.insert(orders).values({
      id: crypto.randomUUID(),
      storeId: body.storeId,
      tableId: body.tableId ?? null,
      sessionId: body.sessionId ?? null,
      status: "pending",
      paymentStatus: "unpaid",
      subtotal,
      tax,
      total,
      items: JSON.stringify(body.items),
      customerName: body.customerName ?? null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }).returning();

    if (!order) return reply.code(500).send({ error: apiError(500, "ORDER_CREATE_FAILED", "Failed to create order") });
    return reply.code(201).send({ ok: true, order });
  });

  // List orders for a store, newest first.
  app.get("/:storeId", async (request) => {
    const { storeId } = z.object({ storeId: z.string() }).parse(request.params);
    const db = getDb();
    const rows = await db.query.orders.findMany({
      where: eq(orders.storeId, storeId),
      orderBy: desc(orders.createdAt),
      limit: 100,
    });
    return { storeId, orders: rows };
  });

  // Patch order status — the KDS advances state.
  app.patch("/:id/status", async (request, reply) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const { status } = z.object({ status: z.enum(["pending", "confirmed", "preparing", "ready", "served", "cancelled"]) }).parse(request.body);
    const db = getDb();
    const [updated] = await db.update(orders).set({ status, updatedAt: Date.now() }).where(eq(orders.id, id)).returning();
    if (!updated) return reply.code(404).send({ error: apiError(404, "ORDER_NOT_FOUND", "Order not found") });
    return { ok: true, order: updated };
  });
}

export type { Result };
export { err, ok };
