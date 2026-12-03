import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { createApp } from "../../api/dist/app.js";

const host = "127.0.0.1";
const adminDirectory = fileURLToPath(new URL("../", import.meta.url));

test("the development admin panel serves its route and proxies the API to Express", async (context) => {
  const api = createApp().listen(0, host);
  await once(api, "listening");
  context.after(() => new Promise((resolve, reject) => {
    api.close((error) => error ? reject(error) : resolve());
  }));

  const previousTarget = process.env.FLIGHT7_API_TARGET;
  process.env.FLIGHT7_API_TARGET = `http://${host}:${api.address().port}`;
  let vite;
  try {
    vite = await createServer({
      root: adminDirectory,
      server: { host, hmr: false, watch: null },
    });
  } finally {
    if (previousTarget === undefined) {
      delete process.env.FLIGHT7_API_TARGET;
    } else {
      process.env.FLIGHT7_API_TARGET = previousTarget;
    }
  }

  context.after(() => vite.close());
  await vite.listen(0);
  const origin = `http://${host}:${vite.httpServer.address().port}`;

  const panel = await fetch(`${origin}/admin/ingresar`, { headers: { Accept: "text/html" } });
  assert.equal(panel.status, 200);
  const page = await panel.text();
  assert.match(page, /Administration \| Flight7/);
  assert.match(page, /\/admin\/src\/main\.tsx/);

  const health = await fetch(`${origin}/api/health`);
  assert.equal(health.status, 200);
  assert.match(health.headers.get("content-type") ?? "", /^application\/json\b/);
  assert.deepEqual(await health.json(), { status: "ok" });

  const missing = await fetch(`${origin}/api/missing`);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: "not_found" });
});
