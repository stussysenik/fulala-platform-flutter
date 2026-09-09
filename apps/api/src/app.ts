/**
 * App factory — builds and configures the Fastify instance. Kept separate from
 * server.ts so it can be imported by tests and the Vercel serverless entry
 * without starting a listener.
 */
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import { ZodError } from "zod";
import { apiError, type ApiError } from "./lib/result.js";
import { healthRoutes } from "./routes/health.js";
import { menuRoutes } from "./routes/menu.js";
import { orderRoutes } from "./routes/orders.js";
import { qrRoutes } from "./routes/qr.js";
import { paymentRoutes } from "./routes/payments.js";
import { screenRoutes } from "./routes/screens.js";

export interface BuildOptions {
  logger?: boolean;
}

export async function buildApp(opts: BuildOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.logger ?? false,
    genReqId: () => crypto.randomUUID(),
  });

  await app.register(cors, { origin: true, credentials: true });
  await app.register(websocket);

  // ── Error shaping — Zod + ApiError → consistent JSON ──────────────────
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: apiError(400, "VALIDATION_ERROR", "Request validation failed", error.issues),
      });
    }
    const apiErr = error as Partial<ApiError> & Error;
    if (apiErr.status && apiErr.code) {
      return reply.code(apiErr.status).send({ error: apiErr });
    }
    request.log.error(error);
    return reply.code(500).send({
      error: apiError(500, "INTERNAL_ERROR", "An unexpected error occurred"),
    });
  });

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send({ error: apiError(404, "NOT_FOUND", `No route ${request.method} ${request.url}`) });
  });

  // ── Routes ────────────────────────────────────────────────────────────
  await app.register(healthRoutes, { prefix: "/health" });
  await app.register(menuRoutes, { prefix: "/api/menu" });
  await app.register(orderRoutes, { prefix: "/api/orders" });
  await app.register(qrRoutes, { prefix: "/api/qr" });
  await app.register(paymentRoutes, { prefix: "/api/payments" });
  await app.register(screenRoutes, { prefix: "/api/screens" });

  return app;
}
