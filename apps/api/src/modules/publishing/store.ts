import type { PoolClient } from "pg";

export interface Snapshot {
  path: string;
  slug: string;
  projectSlug: string;
  projectTitle: string;
  title: string;
  description: string;
  sidebarPosition: number;
  markdown: string;
  frontMatter: Record<string, unknown>;
  baseBlobSha: string | null;
}

export type PublicationStatus = "queued" | "validating" | "deploying" | "published" | "failed" | "conflict";

export interface PublicationRow {
  id: string;
  document_id: string;
  revision: number;
  actor: string;
  snapshot: Snapshot;
  status: PublicationStatus;
  error: string | null;
  base_sha: string | null;
  head_sha: string | null;
  pull_number: number | null;
  commit_sha: string | null;
  blob_sha: string | null;
  url: string | null;
  run_id: string | null;
  run_attempt: number | null;
  retry_run: boolean;
  created_at: Date;
  updated_at: Date;
}

export function publicPublication(job: PublicationRow) {
  return {
    id: job.id,
    documentId: job.document_id,
    revision: job.revision,
    status: job.status,
    error: job.error,
    commitSha: job.commit_sha,
    url: job.url,
    createdAt: job.created_at,
    updatedAt: job.updated_at,
  };
}

export async function transaction<T>(db: PoolClient, operation: () => Promise<T>): Promise<T> {
  await db.query("BEGIN");
  try {
    const value = await operation();
    await db.query("COMMIT");
    return value;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}

export async function audit(db: PoolClient, id: string, actor: string, status: PublicationStatus, details?: string) {
  await db.query(
    "INSERT INTO publication_events(publication_id, actor, status, details) VALUES ($1, $2, $3, $4)",
    [id, actor, status, details ?? null],
  );
}
