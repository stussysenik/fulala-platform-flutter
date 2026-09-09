/**
 * Vercel serverless entrypoint. Wraps the Fastify app so Vercel can invoke it
 * as a function. Each request is handled through Fastify's `inject` via the
 * `ready()` + `server` handle pattern.
 */
import { buildApp } from "./app.js";

const promise = buildApp({ logger: false }).then((app) => app.ready().then(() => app));

export default async function handler(req: any, res: any) {
  const app = await promise;
  app.server.emit("request", req, res);
}
