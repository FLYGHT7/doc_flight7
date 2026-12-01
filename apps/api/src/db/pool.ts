import pg from "pg";
import type { Pool, PoolClient } from "pg";

export function createPool(connectionString: string): Pool {
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5_000 });
  pool.on("error", (error) => {
    console.error("Conexión PostgreSQL inactiva interrumpida", error.message);
  });
  return pool;
}

export async function inTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let releaseError: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      releaseError = rollbackError instanceof Error ? rollbackError : new Error("Falló ROLLBACK");
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}
