import { ContentError, validateMarkdown } from "@flight7/content";
import type { PoolClient } from "pg";
import { HttpError } from "../../http/errors.ts";

export interface Project {
  id: string;
  slug: string;
  title: string;
  description: string;
}

export interface DocumentRow {
  id: string;
  project_id: string;
  slug: string;
  path: string;
  base_blob_sha: string | null;
  published_revision: number | null;
  title: string;
  description: string;
  sidebar_position: number;
  markdown: string;
  front_matter: Record<string, unknown>;
  revision: number;
  updated_at: Date;
}

export const docsPath = "apps/docs/docs/proyectos";
export const sourceRoot = new URL("../../../../../", import.meta.url);

export function editorialFields(payload: Record<string, unknown>) {
  const { title, description } = payload;
  if (typeof title !== "string" || !title.trim() || title.trim().length > 160 || /[\p{Cc}]/u.test(title)) {
    throw new HttpError(422, "invalid_title", "El título debe tener entre 1 y 160 caracteres en una línea.");
  }
  if (description !== undefined && (
    typeof description !== "string" || description.length > 500 || /[\p{Cc}]/u.test(description)
  )) {
    throw new HttpError(422, "invalid_description", "El resumen debe tener hasta 500 caracteres en una línea.");
  }
  return { title: title.trim(), description: (description ?? "").trim() };
}

export function slugFor(title: string): string {
  const slug = title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z\d]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-$/, "");
  if (!slug) throw new HttpError(422, "invalid_slug", "Usa al menos una letra latina o un número en el título.");
  return slug;
}

export function checkMarkdown(markdown: unknown): string {
  if (typeof markdown !== "string" || Buffer.byteLength(markdown, "utf8") > 250_000) {
    throw new HttpError(422, "invalid_markdown", "La guía debe tener un cuerpo Markdown de hasta 250 KB.");
  }
  try {
    validateMarkdown(markdown);
  } catch (error) {
    if (error instanceof ContentError) throw new HttpError(422, "invalid_markdown", error.message);
    throw error;
  }
  return markdown;
}

export function documentUrl(row: Pick<DocumentRow, "path" | "slug" | "front_matter">): string {
  const slug = row.front_matter.slug;
  if (typeof slug === "string" && /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\/?$/.test(slug)) {
    return `/proyectos${slug.replace(/\/$/, "")}/`;
  }
  const pathParts = row.path.slice(docsPath.length + 1).split("/");
  const projectSlug = pathParts[0];
  const docSlug = row.slug === "index" ? "" : `/${row.slug}`;
  return `/proyectos/${projectSlug}${docSlug}/`;
}

export function documentSummary(row: Omit<DocumentRow, "markdown">) {
  return {
    id: row.id,
    projectId: row.project_id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    sidebarPosition: row.sidebar_position,
    revision: row.revision,
    path: row.path,
    baseBlobSha: row.base_blob_sha,
    publishedRevision: row.published_revision,
    updatedAt: row.updated_at.toISOString(),
    previewUrl: `/api/documents/${row.id}/preview`,
    publishedUrl: row.published_revision === null ? null : documentUrl(row),
  };
}

export function documentDetail(row: DocumentRow) {
  let validationError: string | undefined;
  try {
    checkMarkdown(row.markdown);
  } catch (error) {
    if (!(error instanceof HttpError)) throw error;
    validationError = error.message;
  }
  return { ...documentSummary(row), markdown: row.markdown, editable: !validationError, validationError };
}

export async function saveRevision(db: PoolClient, document: DocumentRow): Promise<void> {
  await db.query(
    `INSERT INTO document_revisions
      (document_id, revision, title, description, sidebar_position, markdown, front_matter)
     SELECT id, revision, title, description, sidebar_position, markdown, front_matter
     FROM documents WHERE id = $1 AND revision = $2`,
    [document.id, document.revision],
  );
}
