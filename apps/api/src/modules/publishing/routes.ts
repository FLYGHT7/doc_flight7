import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import { draftMediaIds, validateMarkdown } from "@flight7/content";
import { documentDetail, saveRevision, type DocumentRow } from "../documents/editorial.ts";
import { publishingConfig } from "./config.ts";
import { audit, publicPublication, transaction, type PublicationRow, type Snapshot } from "./store.ts";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class PublicationRequestError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function createPublishingRouter(pool: Pool, requireAdmin: RequestHandler) {
  const router = Router();
  router.use(requireAdmin);

  router.get("/", async (req, res) => {
    const { documentId } = req.query;
    if (typeof documentId !== "string" || !uuid.test(documentId)) {
      res.status(400).json({ error: "invalid_document", message: "Selecciona una guía válida." });
      return;
    }
    const { rows } = await pool.query<PublicationRow>(
      "SELECT * FROM publications WHERE document_id = $1 ORDER BY created_at DESC LIMIT 20",
      [documentId],
    );
    res.json({ publications: rows.map(publicPublication) });
  });

  router.get("/:id", async (req, res) => {
    if (!uuid.test(req.params.id)) {
      res.status(404).json({ error: "not_found", message: "No se encontró esta publicación." });
      return;
    }
    const { rows: [job] } = await pool.query<PublicationRow>("SELECT * FROM publications WHERE id = $1", [req.params.id]);
    if (!job) {
      res.status(404).json({ error: "not_found", message: "No se encontró esta publicación." });
      return;
    }
    res.json({ publication: publicPublication(job) });
  });

  router.post("/", async (req, res) => {
    if (!publishingConfig(process.env)) {
      res.status(503).json({ error: "publishing_unavailable", message: "La publicación aún no está configurada." });
      return;
    }
    const { documentId, revision } = req.body ?? {};
    if (typeof documentId !== "string" || !uuid.test(documentId)
        || !Number.isInteger(revision) || revision < 1 || revision > 2147483647) {
      res.status(400).json({ error: "invalid_revision", message: "Guarda una revisión válida antes de publicar." });
      return;
    }

    const actor: string = res.locals.session.subject;
    const db = await pool.connect();
    try {
      const job = await transaction(db, async () => {
        const { rows: [document] } = await db.query<{
          revision: number;
          path: string;
          slug: string;
          project_slug: string;
          project_title: string;
          base_blob_sha: string | null;
          title: string;
          description: string;
          sidebar_position: number;
          markdown: string;
          front_matter: Record<string, unknown>;
        }>(
          `SELECT d.revision, d.path, d.slug, d.base_blob_sha, p.slug AS project_slug, p.title AS project_title,
            d.title, d.description, d.sidebar_position, d.markdown, d.front_matter
            FROM documents d JOIN projects p ON p.id = d.project_id
            WHERE d.id = $1 FOR UPDATE OF d`,
          [documentId],
        );
        if (!document) throw new PublicationRequestError(404, "not_found", "No se encontró esta guía.");
        const { rows: [existing] } = await db.query<PublicationRow>(
          "SELECT * FROM publications WHERE document_id = $1 AND revision = $2",
          [documentId, revision],
        );
        if (existing) return existing;
        if (revision !== document.revision) {
          throw new PublicationRequestError(409, "stale_revision", "La guía cambió. Abre la revisión actual antes de publicar.");
        }
        const { rowCount } = await db.query(
          "SELECT 1 FROM publications WHERE document_id = $1 AND status IN ('queued','validating','deploying')",
          [documentId],
        );
        if (rowCount) throw new PublicationRequestError(409, "publication_pending", "Esta guía tiene una publicación en curso.");

        try {
          validateMarkdown(document.markdown);
          if (draftMediaIds(document.markdown).length > 20) throw new Error("La guía admite hasta 20 capturas nuevas por publicación.");
        } catch (error) {
          throw new PublicationRequestError(422, "invalid_content", error instanceof Error ? error.message : "Revisa el contenido de la guía.");
        }
        const snapshot: Snapshot = {
          path: document.path,
          slug: document.slug,
          projectSlug: document.project_slug,
          projectTitle: document.project_title,
          title: document.title,
          description: document.description,
          sidebarPosition: document.sidebar_position,
          markdown: document.markdown,
          frontMatter: document.front_matter,
          baseBlobSha: document.base_blob_sha,
        };
        const { rows: [created] } = await db.query<PublicationRow>(
          "INSERT INTO publications(document_id, revision, actor, snapshot) VALUES ($1, $2, $3, $4) RETURNING *",
          [documentId, revision, actor, snapshot],
        );
        await audit(db, created.id, actor, "queued");
        return created;
      });
      res.status(202).json({ publication: publicPublication(job) });
    } catch (error) {
      if (!(error instanceof PublicationRequestError)) throw error;
      res.status(error.status).json({ error: error.code, message: error.message });
    } finally {
      db.release();
    }
  });

  router.post("/:id/retry", async (req, res) => {
    if (!publishingConfig(process.env)) {
      res.status(503).json({ error: "publishing_unavailable", message: "La publicación aún no está configurada." });
      return;
    }
    if (!uuid.test(req.params.id)) {
      res.status(404).json({ error: "not_found", message: "No se encontró esta publicación." });
      return;
    }
    const actor: string = res.locals.session.subject;
    const db = await pool.connect();
    try {
      const result = await transaction(db, async () => {
        const { rows: [reference] } = await db.query<{ document_id: string }>(
          "SELECT document_id FROM publications WHERE id = $1", [req.params.id],
        );
        if (!reference) throw new PublicationRequestError(404, "not_found", "No se encontró esta publicación.");
        await db.query("SELECT id FROM documents WHERE id = $1 FOR UPDATE", [reference.document_id]);
        const { rows: [job] } = await db.query<PublicationRow>(
          "SELECT * FROM publications WHERE id = $1 FOR UPDATE", [req.params.id],
        );
        if (["queued", "validating", "deploying"].includes(job.status)) return job;
        if (job.status !== "failed") {
          throw new PublicationRequestError(409, "not_retryable", "Sólo se pueden reintentar las publicaciones fallidas.");
        }
        const { rowCount } = await db.query(
          "SELECT 1 FROM publications WHERE document_id = $1 AND status IN ('queued','validating','deploying')",
          [job.document_id],
        );
        if (rowCount) throw new PublicationRequestError(409, "publication_pending", "Esta guía tiene una publicación en curso.");
        const { rows: [updated] } = await db.query<PublicationRow>(
          `UPDATE publications SET status = CASE WHEN commit_sha IS NOT NULL THEN 'deploying'
            WHEN pull_number IS NOT NULL THEN 'validating' ELSE 'queued' END,
            retry_run = run_id IS NOT NULL, error = NULL, updated_at = now() WHERE id = $1 RETURNING *`,
          [job.id],
        );
        await audit(db, updated.id, actor, updated.status, "Reintento solicitado");
        return updated;
      });
      res.status(202).json({ publication: publicPublication(result) });
    } catch (error) {
      if (!(error instanceof PublicationRequestError)) throw error;
      res.status(error.status).json({ error: error.code, message: error.message });
    } finally {
      db.release();
    }
  });

  router.post("/:id/restore", async (req, res) => {
    const { revision } = req.body ?? {};
    if (!uuid.test(req.params.id) || !Number.isInteger(revision) || revision < 1 || revision > 2147483647) {
      res.status(400).json({ error: "invalid_revision", message: "Selecciona una publicación y revisión válidas." });
      return;
    }
    const actor: string = res.locals.session.subject;
    const db = await pool.connect();
    try {
      const document = await transaction(db, async () => {
        const { rows: [job] } = await db.query<PublicationRow>(
          "SELECT * FROM publications WHERE id = $1 AND status = 'published'", [req.params.id],
        );
        if (!job) throw new PublicationRequestError(404, "not_found", "No se encontró la versión publicada.");
        const snapshot = job.snapshot;
        const { rows: [restored] } = await db.query<DocumentRow>(
          `UPDATE documents SET title = $3, description = $4, sidebar_position = $5,
            markdown = $6, front_matter = $7, revision = revision + 1, updated_at = now()
            WHERE id = $1 AND revision = $2 RETURNING *`,
          [job.document_id, revision, snapshot.title, snapshot.description,
            snapshot.sidebarPosition, snapshot.markdown, snapshot.frontMatter],
        );
        if (!restored) {
          throw new PublicationRequestError(409, "stale_revision", "La guía cambió. Abre la revisión actual antes de restaurar.");
        }
        await saveRevision(db, restored);
        await audit(db, job.id, actor, "published", `Restaurada como borrador ${restored.revision}`);
        return restored;
      });
      res.json({ document: documentDetail(document) });
    } catch (error) {
      if (!(error instanceof PublicationRequestError)) throw error;
      res.status(error.status).json({ error: error.code, message: error.message });
    } finally {
      db.release();
    }
  });

  return router;
}
