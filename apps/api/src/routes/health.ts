import type { FastifyInstance } from "fastify";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/", async () => ({
    status: "ok",
    service: "fulala-api",
    version: "1.0.0",
    time: Date.now(),
  }));

  app.get("/ready", async () => {
    // Lightweight readiness — confirms DB connectivity.
    try {
      const { getRawClient } = await import("../db/client.js");
      const client = getRawClient();
      await client.execute("SELECT 1");
      return { status: "ready", db: "connected" };
    } catch (e) {
      return { status: "not_ready", db: "disconnected", error: (e as Error).message };
    }
  });
}
