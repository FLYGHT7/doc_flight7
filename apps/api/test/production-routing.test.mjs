import assert from "node:assert/strict";
import { once } from "node:events";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import express from "express";
import { createApp } from "../dist/app.js";

const docsDirectory = fileURLToPath(new URL("../../docs/build/", import.meta.url));
const adminDirectory = fileURLToPath(new URL("../../admin/dist/", import.meta.url));

async function startFixture(context) {
  const app = createApp();
  app.use("/admin", express.static(adminDirectory, { index: false, redirect: false }));
  app.use("/admin/assets", (_request, response) => response.sendStatus(404));
  app.get(["/admin/", "/admin/ingresar", "/admin/estado"], (_request, response) => {
    response.sendFile(join(adminDirectory, "index.html"));
  });
  app.use(express.static(docsDirectory));

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  context.after(
    () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }),
  );
  return `http://127.0.0.1:${server.address().port}`;
}

test("the production build preserves its routes, assets, and JSON responses", async (context) => {
  const origin = await startFixture(context);

  await context.test("Docusaurus serves the catalog and guide at their direct URLs", async () => {
    const catalog = await fetch(`${origin}/`);
    assert.equal(catalog.status, 200);
    const catalogPage = await catalog.text();
    assert.match(catalogPage, /<html\b[^>]*\blang="en"/);
    assert.ok(catalogPage.includes("QGIS project guides"));
    assert.doesNotMatch(catalogPage, /Manage documentation|href=["'][^"']*\/admin(?:\/|["'])/i);

    const guide = await fetch(`${origin}/proyectos/inventario-vial/actualizar-capas/`);
    assert.equal(guide.status, 200);
    assert.match(guide.headers.get("content-type") ?? "", /^text\/html\b/);
    const page = await guide.text();
    assert.ok(page.includes("Update layers"));
    assert.ok(page.includes("Example fields"));
    assert.ok(page.includes("<table"), "The guide must include a rendered Markdown table");
    assert.ok(page.includes("id_tramo"));
  });

  await context.test("Vite serves the admin panel and its assets under /admin", async () => {
    const login = await fetch(`${origin}/admin/ingresar`);
    assert.equal(login.status, 200);
    assert.match(await login.text(), /Administration \| Flight7/);

    const panel = await fetch(`${origin}/admin/estado`);
    assert.equal(panel.status, 200);
    assert.match(panel.headers.get("content-type") ?? "", /^text\/html\b/);
    const page = await panel.text();
    assert.match(page, /<html\b[^>]*\blang="en"/);
    assert.ok(page.includes("Administration | Flight7"));

    for (const [extension, contentType] of [
      ["js", /^(?:text|application)\/javascript\b/],
      ["css", /^text\/css\b/],
    ]) {
      const assetPath = page.match(new RegExp(`"(/admin/assets/[^"]+\\.${extension})"`))?.[1];
      assert.ok(assetPath, `Expected a .${extension} asset under /admin/assets`);
      const asset = await fetch(new URL(assetPath, origin));
      assert.equal(asset.status, 200);
      assert.match(asset.headers.get("content-type") ?? "", contentType);
      await asset.arrayBuffer();
    }

    const missingAsset = await fetch(`${origin}/admin/assets/missing-file.js`);
    assert.equal(missingAsset.status, 404);
    await missingAsset.text();
  });

  await context.test("Express preserves the API's JSON responses", async () => {
    const health = await fetch(`${origin}/api/health`);
    assert.equal(health.status, 200);
    assert.match(health.headers.get("content-type") ?? "", /^application\/json\b/);
    assert.deepEqual(await health.json(), { status: "ok" });

    const missing = await fetch(`${origin}/api/missing`);
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get("content-type") ?? "", /^application\/json\b/);
    assert.deepEqual(await missing.json(), { error: "not_found" });
  });
});
