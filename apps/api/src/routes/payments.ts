/**
 * Payment routes — create a Stripe PaymentIntent (pay-at-table) and refund.
 * The client never names the price; the server derives it from the order.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createPaymentIntent, refundPayment } from "../services/payments.js";

export async function paymentRoutes(app: FastifyInstance) {
  // Create a PaymentIntent for an order → returns client_secret for the kiosk.
  app.post("/intent", async (request, reply) => {
    const body = z.object({ storeId: z.string(), orderId: z.string() }).parse(request.body);
    const result = await createPaymentIntent(body.storeId, body.orderId);
    if (!result.ok) return reply.code(result.error.status).send({ error: result.error });
    return reply.send({ ok: true, clientSecret: result.value.clientSecret, paymentIntentId: result.value.paymentIntentId });
  });

  // Refund a paid order — manager/owner only (auth wired in later).
  app.post("/refund", async (request, reply) => {
    const body = z.object({ storeId: z.string(), orderId: z.string(), reason: z.string() }).parse(request.body);
    const result = await refundPayment(body.storeId, body.orderId, body.reason);
    if (!result.ok) return reply.code(result.error.status).send({ error: result.error });
    return reply.send({ ok: true, refunded: result.value.refunded });
  });
}
