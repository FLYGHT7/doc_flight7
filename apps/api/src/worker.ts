import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import { publishingConfig } from "./modules/publishing/config.ts";
import { Publisher } from "./modules/publishing/publisher.ts";

const config = publishingConfig(process.env);
const connectionString = process.env.DATABASE_URL;
if (!config || !connectionString) {
  throw new Error("Configura la publicación y DATABASE_URL antes de iniciar el proceso.");
}
const verifyOrigin = new URL(process.env.DOCS_VERIFY_ORIGIN || "http://127.0.0.1:8091");
if (verifyOrigin.protocol !== "http:" || verifyOrigin.hostname !== "127.0.0.1"
    || verifyOrigin.href !== `${verifyOrigin.origin}/`) {
  throw new Error("DOCS_VERIFY_ORIGIN debe ser el origen HTTP local del VPS.");
}

const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 5000 });
const publisher = new Publisher(config, verifyOrigin.origin);
const stop = new AbortController();
process.once("SIGINT", () => stop.abort());
process.once("SIGTERM", () => stop.abort());
pool.on("error", () => console.error("Se perdió una conexión inactiva de publicación."));

try {
  while (!stop.signal.aborted) {
    try {
      const client = await pool.connect();
      try {
        await publisher.runNext(client);
      } finally {
        client.release();
      }
    } catch {
      console.error("No se pudo consultar o guardar la cola de publicación.");
    }
    await delay(10_000, undefined, { signal: stop.signal }).catch(() => undefined);
  }
} finally {
  await pool.end();
}
