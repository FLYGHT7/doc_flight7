import { renderPreview } from "@flight7/content";
import { Router } from "express";
import { realpath, stat } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { inTransaction } from "../../db/pool.ts";
import { HttpError } from "../../http/errors.ts";
import { asRecord, uuid } from "../../http/input.ts";
import { checkMarkdown, documentDetail, documentUrl, editorialFields, saveRevision, sourceRoot } from "./editorial.ts";
import type { DocumentRow } from "./editorial.ts";

const documentMissing = () => new HttpError(404, "document_not_found", "No se encontró la guía.");
const assetMissing = () => new HttpError(404, "asset_not_found", "No se encontró la captura publicada.");
const localRaster = /^[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*\.(?:png|jpe?g|webp|gif|avif)$/i;

function preview(document: DocumentRow, markdown: string): string {
  return renderPreview(markdown, {
    documentUrl: documentUrl(document),
    resolveImage: (path) => path.startsWith("/api/media/")
      ? path
      : `/api/documents/${document.id}/assets/${path.replace(/^\.\//, "")}`,
  });
}

export function createDocumentsRouter(pool: Pool) {
  const router = Router();
  router.get("/:id", async (request, response) => {
    const result = await pool.query<DocumentRow>("SELECT * FROM documents WHERE id = $1", [uuid(request.params.id)]);
    if (!result.rows[0]) throw documentMissing();
    response.json({ document: documentDetail(result.rows[0]) });
  });

  router.put("/:id", async (request, response) => {
    const id = uuid(request.params.id);
    const payload = asRecord(request.body);
    const { title, description } = editorialFields(payload);
    const { revision, sidebarPosition } = payload;
    if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision <= 0) {
      throw new HttpError(422, "invalid_revision", "La revisión del borrador es obligatoria.");
    }
    if (typeof sidebarPosition !== "number" || !Number.isSafeInteger(sidebarPosition) ||
        sidebarPosition < 0 || sidebarPosition > 9999) {
      throw new HttpError(422, "invalid_sidebar_position", "El orden debe ser un entero entre 0 y 9999.");
    }
    const markdown = checkMarkdown(payload.markdown);
    const document = await inTransaction(pool, async (db) => {
      const existing = await db.query<DocumentRow>("SELECT * FROM documents WHERE id = $1 FOR UPDATE", [id]);
      const current = existing.rows[0];
      if (!current) throw documentMissing();
      checkMarkdown(current.markdown);
      if (current.revision !== revision) {
        // An acknowledged retry returns the same revision after a connection is interrupted.
        if (current.revision === revision + 1 && current.title === title && current.description === description &&
            current.sidebar_position === sidebarPosition && current.markdown === markdown) return current;
        throw new HttpError(409, "revision_conflict", "La guía cambió en otra sesión. Recupera la última versión.");
      }
      if (current.title === title && current.description === description &&
          current.sidebar_position === sidebarPosition && current.markdown === markdown) return current;
      const updated = await db.query<DocumentRow>(
        `UPDATE documents SET title = $2, description = $3, sidebar_position = $4, markdown = $5,
         revision = revision + 1, updated_at = now() WHERE id = $1 RETURNING *`,
        [id, title, description, sidebarPosition, markdown],
      );
      await saveRevision(db, updated.rows[0]);
      return updated.rows[0];
    });
    response.json({ document: documentDetail(document) });
  });

  router.get("/:id/preview", async (request, response) => {
    const result = await pool.query<DocumentRow>("SELECT * FROM documents WHERE id = $1", [uuid(request.params.id)]);
    const document = result.rows[0];
    if (!document) throw documentMissing();
    response.json({ html: preview(document, checkMarkdown(document.markdown)) });
  });

  router.post("/:id/preview", async (request, response) => {
    const result = await pool.query<DocumentRow>("SELECT * FROM documents WHERE id = $1", [uuid(request.params.id)]);
    const document = result.rows[0];
    if (!document) throw documentMissing();
    response.json({ html: preview(document, checkMarkdown(asRecord(request.body).markdown)) });
  });

  router.get("/:id/assets/*asset", async (request, response) => {
    const parts = request.params.asset;
    const filename = Array.isArray(parts) ? parts.join("/") : parts;
    if (!localRaster.test(filename) || filename.split("/").some((part) => part === "." || part === "..")) throw assetMissing();
    const { rows } = await pool.query<{ path: string }>("SELECT path FROM documents WHERE id = $1", [uuid(request.params.id)]);
    const document = rows[0];
    if (!document) throw documentMissing();
    if (!/^apps\/docs\/docs\/proyectos\/[a-z0-9-]+\/[a-z0-9-]+\.md$/.test(document.path)) throw assetMissing();

    let asset: string;
    try {
      const project = await realpath(dirname(fileURLToPath(new URL(document.path, sourceRoot))));
      const checkout = await realpath(fileURLToPath(new URL("apps/docs/docs/proyectos/", sourceRoot)));
      const projectPath = relative(checkout, project);
      if (!projectPath || projectPath.startsWith("..") || isAbsolute(projectPath)) throw assetMissing();
      asset = await realpath(resolve(project, filename));
      const assetPath = relative(project, asset);
      const info = await stat(asset);
      if (!assetPath || assetPath.startsWith("..") || isAbsolute(assetPath) ||
          !localRaster.test(assetPath) || !info.isFile() || info.size > 6 * 1024 * 1024) throw assetMissing();
    } catch (error) {
      if (error instanceof HttpError || (error && typeof error === "object" && "code" in error &&
          ["ENOENT", "ENOTDIR"].includes(String(error.code)))) throw assetMissing();
      throw error;
    }
    response.set("X-Content-Type-Options", "nosniff").sendFile(asset);
  });
  return router;
}
