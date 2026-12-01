import { createApp } from "./app.ts";
import { readPortalConfig, readServerConfig } from "./config/env.ts";
import { createPool } from "./db/pool.ts";

const { host, port } = readServerConfig(process.env);
const config = readPortalConfig(process.env);
const pool = config ? createPool(config.databaseUrl) : undefined;
const server = createApp(config && pool ? { config, pool } : undefined).listen(port, host, (error) => {
  if (error) {
    console.error("No se pudo iniciar la API.", error);
    process.exitCode = 1;
    return;
  }

  console.log(`API Flight7 disponible en http://${host}:${port}/api/health`);
});

function stop() {
  server.close(async () => {
    await pool?.end();
  });
}

process.once("SIGINT", stop);
process.once("SIGTERM", stop);
