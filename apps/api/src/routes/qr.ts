/**
 * QR routes — provision/rotate codes, and the scan → open-session flow.
 * The scan endpoint is public (no auth — it's hit by a phone camera).
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { openSessionFromScan, provisionQr, rotateQr } from "../services/qr.js";
import { apiError } from "../lib/result.js";
import { loadEnv } from "../config/env.js";

export async function qrRoutes(app: FastifyInstance) {
  // Provision a QR code for a table.
  app.post("/provision", async (request, reply) => {
    const body = z.object({ storeId: z.string(), tableId: z.string() }).parse(request.body);
    const result = await provisionQr(body.storeId, body.tableId, loadEnv().API_BASE_URL);
    if (!result.ok) return reply.code(result.error.status).send({ error: result.error });
    return reply.code(201).send({ ok: true, qr: result.value });
  });

  // Rotate (re-mint) a table's active QR code.
  app.post("/rotate", async (request, reply) => {
    const body = z.object({ storeId: z.string(), tableId: z.string() }).parse(request.body);
    const result = await rotateQr(body.storeId, body.tableId, loadEnv().API_BASE_URL);
    if (!result.ok) return reply.code(result.error.status).send({ error: result.error });
    return reply.code(201).send({ ok: true, qr: result.value });
  });

  // Public: scan → resolve table + open/reuse session.
  app.post("/scan", async (request, reply) => {
    const body = z.object({ token: z.string().min(1) }).parse(request.body);
    const result = await openSessionFromScan(body.token);
    if (!result.ok) return reply.code(result.error.status).send({ error: result.error });
    return reply.send({ ok: true, ...result.value });
  });
}
