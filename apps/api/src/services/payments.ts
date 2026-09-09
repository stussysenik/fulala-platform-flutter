/**
 * Payment service — Stripe PaymentIntents for pay-at-table.
 *
 * Architecture note: this ports the *discipline* of Stack A's Effect payment
 * service (typed errors, idempotent, provider-as-layer) into plain TS so the
 * whole API stays dependency-light. The amount is derived server-side from the
 * stored order total — the client never names the price.
 */
import Stripe from "stripe";
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client.js";
import { orders, payments } from "../db/schema.js";
import { apiError, err, ok, type Result } from "../lib/result.js";
import { loadEnv } from "../config/env.js";

let _stripe: Stripe | null = null;
function stripe(): Stripe {
  if (!_stripe) _stripe = new Stripe(loadEnv().STRIPE_SECRET_KEY);
  return _stripe;
}

export interface PaymentIntentResult {
  clientSecret: string;
  paymentIntentId: string;
}

export async function createPaymentIntent(
  storeId: string,
  orderId: string,
): Promise<Result<PaymentIntentResult>> {
  const db = getDb();
  const order = await db.query.orders.findFirst({
    where: and(eq(orders.id, orderId), eq(orders.storeId, storeId)),
  });
  if (!order) return err(apiError(404, "ORDER_NOT_FOUND", "Order not found"));
  if (order.paymentStatus === "paid") return err(apiError(409, "ALREADY_PAID", "Order is already paid"));
  if (order.total <= 0) return err(apiError(422, "NO_PAYABLE_TOTAL", "Order has no payable total"));

  const idempotencyKey = `order_${orderId}`;
  const s = stripe();
  const intent = await s.paymentIntents.create(
    {
      amount: Math.round(order.total * 100), // CZK minor unit is haléř (×100)
      currency: "czk",
      metadata: { orderId, storeId },
      automatic_payment_methods: { enabled: true },
    },
    { idempotencyKey },
  );

  if (!intent.client_secret) return err(apiError(502, "STRIPE_NO_SECRET", "Stripe returned no client_secret"));

  await db.insert(payments).values({
    id: crypto.randomUUID(),
    storeId,
    orderId,
    stripePaymentIntentId: intent.id,
    amount: Math.round(order.total * 100),
    currency: "czk",
    status: "pending",
    idempotencyKey,
    createdAt: Date.now(),
  });

  await db.update(orders).set({ paymentStatus: "processing", updatedAt: Date.now() }).where(eq(orders.id, orderId));

  return ok({ clientSecret: intent.client_secret, paymentIntentId: intent.id });
}

export async function refundPayment(
  storeId: string,
  orderId: string,
  reason: string,
): Promise<Result<{ refunded: boolean }>> {
  if (!reason.trim()) return err(apiError(422, "REASON_REQUIRED", "A refund reason is required"));
  const db = getDb();
  const order = await db.query.orders.findFirst({ where: and(eq(orders.id, orderId), eq(orders.storeId, storeId)) });
  if (!order) return err(apiError(404, "ORDER_NOT_FOUND", "Order not found"));
  if (order.paymentStatus === "refunded") return ok({ refunded: true });
  if (order.paymentStatus !== "paid") return err(apiError(409, "NOT_PAID", "Only a paid order can be refunded"));

  const payment = await db.query.payments.findFirst({ where: and(eq(payments.orderId, orderId), eq(payments.status, "succeeded")) });
  if (payment?.stripePaymentIntentId) {
    await stripe().refunds.create(
      { payment_intent: payment.stripePaymentIntentId, reason: "requested_by_customer" },
      { idempotencyKey: `refund_${orderId}` },
    );
    await db.update(payments).set({ status: "refunded", stripeRefundId: `re_${Date.now()}` }).where(eq(payments.id, payment.id));
  }

  await db.update(orders).set({ paymentStatus: "refunded", updatedAt: Date.now() }).where(eq(orders.id, orderId));
  return ok({ refunded: true });
}
