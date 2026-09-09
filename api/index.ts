/**
 * Vercel serverless entrypoint. @vercel/node compiles this file and invokes
 * the default export with (req, res). We delegate to the Fastify app via its
 * raw Node handler — Fastify handles routing, parsing, and the response.
 *
 * The build step (pnpm build) compiles apps/api/src → apps/api/dist, so we
 * import the already-built app graph here.
 */
import { createServer, IncomingMessage, ServerResponse } from "http";
import { buildApp } from "../apps/api/dist/app.js";

let _app: Awaited<ReturnType<typeof buildApp>> | null = null;

async function app() {
  if (_app) return _app;
  _app = await buildApp({ logger: false });
  await _app.ready();
  return _app;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const instance = await app();
  // Fastify exposes its underlying server; emit the request onto it.
  instance.server.emit("request", req, res);
}
