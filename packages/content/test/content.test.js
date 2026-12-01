import assert from "node:assert/strict";
import test from "node:test";
import { ContentError, draftMediaIds, parseDocument, renderPreview, rewriteDraftImages, serializeDocument, validateMarkdown } from "../index.js";

const id = "ee6d3b45-04cc-4846-9ef5-14c9772edcd8";
const draft = [
  "## Capas",
  "",
  "1. Abre la capa.",
  "2. Guarda los cambios.",
  "",
  "| Campo | Valor |",
  "| --- | --- |",
  "| `id` | V-001 |",
  "",
  `![Tabla de atributos](/api/media/${id})`,
  "",
  '::video{provider="youtube" id="dQw4w9WgXcQ" title="Guía de edición"}',
].join("\n");

test("Markdown, YAML y recursos sobreviven a una revisión", () => {
  const metadata = { title: "Inventario vial", slug: "/inventario-vial", custom: { tags: ["qgis"] } };
  const document = parseDocument(serializeDocument(metadata, draft));
  assert.deepEqual(document.frontMatter, metadata);
  assert.equal(document.markdown.trimEnd(), draft);
  validateMarkdown(document.markdown);
  assert.deepEqual(draftMediaIds(document.markdown), [id]);
  const published = rewriteDraftImages(document.markdown, new Map([[id, `./media/${id}.webp`]]));
  assert.match(published, /!\[Tabla de atributos\]\(\.\/media\//);
  assert.deepEqual(draftMediaIds(published), []);
});

test("la vista previa escapa texto y genera tablas y reproductores", () => {
  const html = renderPreview(`${draft}\n\nEl valor es &lt;una etiqueta&gt;.\n`);
  assert.match(html, /<h2>Capas<\/h2>/);
  assert.match(html, /<table><thead>/);
  assert.match(html, /www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  assert.match(html, /&lt;una etiqueta&gt;/);
});

test("rechaza HTML libre y recursos incompatibles", () => {
  for (const markdown of [
    "<div>HTML</div>",
    "[Enlace](data:text/plain,contenido)",
    "![](./foto.webp)",
    "![Captura](../foto.webp)",
    '::video{provider="otro" id="1234" title="Guía"}',
  ]) {
    assert.throws(() => validateMarkdown(markdown), ContentError);
  }
});
