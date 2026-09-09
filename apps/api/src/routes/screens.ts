/**
 * Screen routes — the "tentacle" model. The admin reads/writes the screen
 * registry, display channels, and canvas docs; the TV screens subscribe to
 * their live canvas doc and render it.
 *
 *   registry (what screens exist) ──► channels (which design is live) ──► canvas doc (the design)
 */
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../db/client.js";
import { canvasDocs, displayChannels, screenRegistry } from "../db/schema.js";

export async function screenRoutes(app: FastifyInstance) {
  // ── Registry ────────────────────────────────────────────────────────
  app.get("/registry/:storeId", async (request) => {
    const { storeId } = z.object({ storeId: z.string() }).parse(request.params);
    const db = getDb();
    const rows = await db.select().from(screenRegistry).where(eq(screenRegistry.storeId, storeId)).all();
    return { storeId, screens: rows.filter((r) => !r.archived) };
  });

  // ── Channels (which design is live on each screen) ──────────────────
  app.get("/channels/:storeId", async (request) => {
    const { storeId } = z.object({ storeId: z.string() }).parse(request.params);
    const db = getDb();
    const rows = await db.select().from(displayChannels).where(eq(displayChannels.storeId, storeId)).all();
    return { storeId, channels: rows };
  });

  // ── Live doc for one screen — the TV calls this ─────────────────────
  app.get("/live/:screenSlug", async (request) => {
    const { screenSlug } = z.object({ screenSlug: z.string() }).parse(request.params);
    const db = getDb();
    const channel = await db.select().from(displayChannels).where(eq(displayChannels.screenSlug, screenSlug)).limit(1).get();
    if (!channel?.liveDocId) return { screenSlug, live: false, doc: null };
    const doc = await db.select().from(canvasDocs).where(eq(canvasDocs.docId, channel.liveDocId)).limit(1).get();
    return { screenSlug, live: true, doc: doc ? JSON.parse(doc.doc as string) : null, publishedAt: doc?.publishedAt ?? null };
  });

  // ── Publish a canvas doc (admin) — sets it live on a screen ─────────
  app.post("/publish", async (request, reply) => {
    const body = z.object({
      storeId: z.string(),
      screenSlug: z.string(),
      docId: z.string(),
      doc: z.record(z.string(), z.unknown()),
    }).parse(request.body);
    const db = getDb();

    await db.insert(canvasDocs).values({
      docId: body.docId,
      storeId: body.storeId,
      slug: body.screenSlug,
      kind: "canvas",
      doc: JSON.stringify(body.doc),
      publishedAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }).onConflictDoUpdate({
      target: canvasDocs.docId,
      set: { doc: JSON.stringify(body.doc), publishedAt: Date.now(), updatedAt: Date.now() },
    });

    await db.insert(displayChannels).values({
      screenSlug: body.screenSlug,
      storeId: body.storeId,
      liveDocId: body.docId,
      designIds: JSON.stringify([body.docId]),
      updatedAt: Date.now(),
    }).onConflictDoUpdate({
      target: displayChannels.screenSlug,
      set: { liveDocId: body.docId, updatedAt: Date.now() },
    });

    return reply.code(201).send({ ok: true, screenSlug: body.screenSlug, liveDocId: body.docId });
  });
}
