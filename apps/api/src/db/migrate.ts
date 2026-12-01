import { readFile, readdir } from "node:fs/promises";
import { createPool, inTransaction } from "./pool.ts";

const connection = process.env.DATABASE_URL;
if (!connection) throw new Error("DATABASE_URL es obligatorio para aplicar migraciones.");

const directory = new URL("../../migrations/", import.meta.url);
const names = (await readdir(directory)).filter((name) => /^\d{3}-[a-z-]+\.sql$/.test(name)).sort();
const pool = createPool(connection);
try {
  await inTransaction(pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(741031, 1)");
    await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    for (const name of names) {
      const applied = await db.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name]);
      if (applied.rowCount) continue;
      await db.query(await readFile(new URL(name, directory), "utf8"));
      await db.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      console.log(`Migración aplicada: ${name}`);
    }
  });
} finally {
  await pool.end();
}
