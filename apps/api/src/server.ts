/**
 * Local dev server entrypoint. Vercel uses vercel.ts instead.
 */
import { buildApp } from "./app.js";
import { loadEnv } from "./config/env.js";

const env = loadEnv();

async function main() {
  const app = await buildApp({ logger: true });
  try {
    await app.listen({ port: env.PORT, host: "0.0.0.0" });
    app.log.info(`Fulala API listening on :${env.PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
