import { Router } from "express";
import type { Pool } from "pg";
import { inTransaction } from "../../db/pool.ts";
import { HttpError } from "../../http/errors.ts";
import { asRecord, uuid } from "../../http/input.ts";
import {
  documentDetail, documentSummary, docsPath, editorialFields, saveRevision, slugFor,
} from "../documents/editorial.ts";
import type { DocumentRow, Project } from "../documents/editorial.ts";

export function createProjectsRouter(pool: Pool) {
  const router = Router();

  router.get("/", async (_request, response) => {
    const projects = await pool.query<Project>("SELECT * FROM projects ORDER BY title, id");
    response.json({ projects: projects.rows });
  });

  router.post("/", async (request, response) => {
    const { title, description } = editorialFields(asRecord(request.body));
    const slug = slugFor(title);
    const result = await inTransaction(pool, async (db) => {
      const projects = await db.query<Project>(
        `INSERT INTO projects (slug, title, description)
         VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING RETURNING *`,
        [slug, title, description],
      );
      const project = projects.rows[0];
      if (!project) throw new HttpError(409, "project_exists", "Ya existe un proyecto con esta dirección.");
      const inserted = await db.query<DocumentRow>(
        `INSERT INTO documents (project_id, slug, path, title, description, sidebar_position, markdown, front_matter)
         VALUES ($1, 'index', $2, $3, $4, 1, $5, $6) RETURNING *`,
        [
          project.id, `${docsPath}/${slug}/index.md`, title, description,
          "## Requisitos\n\n- Versión de QGIS\n- Capas y datos necesarios\n\n## Procedimiento\n\n1. Describe el primer paso.\n",
          { slug: `/${slug}` },
        ],
      );
      const document = inserted.rows[0];
      await saveRevision(db, document);
      return { project, document: documentDetail(document) };
    });
    response.status(201).json(result);
  });

  router.get("/:id/documents", async (request, response) => {
    const projectId = uuid(request.params.id);
    const projects = await pool.query<Project>("SELECT * FROM projects WHERE id = $1", [projectId]);
    if (!projects.rows[0]) throw new HttpError(404, "project_not_found", "No se encontró el proyecto.");
    const docs = await pool.query<Omit<DocumentRow, "markdown">>(
      `SELECT id, project_id, slug, path, base_blob_sha, published_revision, title,
         description, sidebar_position, front_matter, revision, updated_at
       FROM documents WHERE project_id = $1
       ORDER BY CASE WHEN slug = 'index' THEN 0 ELSE 1 END, sidebar_position, title`,
      [projectId],
    );
    response.json({ project: projects.rows[0], documents: docs.rows.map(documentSummary) });
  });

  router.post("/:id/documents", async (request, response) => {
    const projectId = uuid(request.params.id);
    const { title, description } = editorialFields(asRecord(request.body));
    const slug = slugFor(title);
    if (slug === "index") throw new HttpError(422, "reserved_slug", "El nombre «index» está reservado para la portada.");
    const document = await inTransaction(pool, async (db) => {
      const projects = await db.query<Project>("SELECT * FROM projects WHERE id = $1 FOR UPDATE", [projectId]);
      const project = projects.rows[0];
      if (!project) throw new HttpError(404, "project_not_found", "No se encontró el proyecto.");
      const result = await db.query<DocumentRow>(
        `INSERT INTO documents (project_id, slug, path, title, description, sidebar_position, markdown, front_matter)
         SELECT $1, $2, $3, $4, $5, COALESCE(max(sidebar_position), 0) + 1, '', $6 FROM documents WHERE project_id = $1
         ON CONFLICT (project_id, slug) DO NOTHING RETURNING *`,
        [projectId, slug, `${docsPath}/${project.slug}/${slug}.md`, title, description, { slug: `/${project.slug}/${slug}` }],
      );
      const created = result.rows[0];
      if (!created) throw new HttpError(409, "document_exists", "Ya existe una guía con esta dirección en el proyecto.");
      await saveRevision(db, created);
      return documentDetail(created);
    });
    response.status(201).json({ document });
  });

  return router;
}
