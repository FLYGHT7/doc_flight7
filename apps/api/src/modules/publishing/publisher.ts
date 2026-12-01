import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { draftMediaIds, rewriteDraftImages, serializeDocument, validateMarkdown } from "@flight7/content";
import type { PublishingConfig } from "./config.ts";
import { GitHub, type FileAddition, type WorkflowRun } from "./github.ts";
import { audit, transaction, type PublicationRow } from "./store.ts";

const docsRoot = "apps/docs/docs/proyectos";
const validSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const activeStages = ["queued", "validating", "deploying"];
const pollLimit = 60 * 60 * 1000;
const publicationLock = 44813011;

function gitBlob(data: Buffer) {
  return createHash("sha1").update(`blob ${data.byteLength}\0`).update(data).digest("hex");
}

class PublicationConflict extends Error {}

export class Publisher {
  readonly github: GitHub;
  readonly config: PublishingConfig;
  readonly verifyOrigin: string;

  constructor(config: PublishingConfig, verifyOrigin: string) {
    this.config = config;
    this.github = new GitHub(config);
    this.verifyOrigin = verifyOrigin;
  }

  async runNext(db: PoolClient) {
    const { rows: [{ locked }] } = await db.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS locked", [publicationLock],
    );
    if (!locked) return;

    try {
      const { rows: [job] } = await db.query<PublicationRow>(
        `SELECT * FROM publications WHERE status = ANY($1)
         ORDER BY created_at, id LIMIT 1`, [activeStages],
      );
      if (!job) return;

      try {
        await this.github.requirePrivateRepository();
        if (job.status === "queued") await this.prepare(db, job);
        if (job.status === "validating") await this.validateAndMerge(db, job);
        if (job.status === "deploying") await this.verifyDeployment(db, job);
      } catch (error) {
        const status = error instanceof PublicationConflict ? "conflict" : "failed";
        const message = error instanceof Error ? error.message.slice(0, 350) : "No se pudo completar la publicación.";
        await transaction(db, async () => {
          await db.query("UPDATE publications SET status = $2, error = $3, updated_at = now() WHERE id = $1", [
            job.id, status, message,
          ]);
          await audit(db, job.id, job.actor, status, message);
        });
      }
    } finally {
      await db.query("SELECT pg_advisory_unlock($1)", [publicationLock]);
    }
  }

  private async prepare(db: PoolClient, job: PublicationRow) {
    const snapshot = job.snapshot;
    const expectedPath = `${docsRoot}/${snapshot.projectSlug}/${snapshot.slug}.md`;
    if (!validSlug.test(snapshot.projectSlug) || !validSlug.test(snapshot.slug) || snapshot.path !== expectedPath) {
      throw new Error("La ruta editorial de la guía no es válida.");
    }
    validateMarkdown(snapshot.markdown);
    const currentBase = await this.github.branchHead(this.config.branch);
    if (!currentBase) throw new Error("No se encontró la rama principal configurada.");
    const base = job.base_sha ?? currentBase;
    const baseBlob = await this.github.blobSha(snapshot.path, base);
    if (baseBlob !== snapshot.baseBlobSha) {
      throw new PublicationConflict("La guía cambió en Git. Revisa los cambios antes de publicar una nueva revisión.");
    }
    if (snapshot.slug !== "index" && !await this.github.blobSha(`${docsRoot}/${snapshot.projectSlug}/index.md`, base)) {
      throw new Error("Publica primero la portada del proyecto.");
    }
    const additions = await this.prepareFiles(db, job, base);
    const changes: (FileAddition & { sha: string })[] = [];
    for (const item of additions) {
      const sha = gitBlob(Buffer.from(item.contents, "base64"));
      if (await this.github.blobSha(item.path, base) !== sha) changes.push({ ...item, sha });
    }
    if (!changes.length) throw new PublicationConflict("El contenido coincide con la versión de Git.");
    const blobSha = gitBlob(Buffer.from(additions[0].contents, "base64"));

    const branch = this.branch(job);
    let head = await this.github.branchHead(branch);
    if (!head) {
      // Save the expected parent before creating any Git state so an interrupted job can resume.
      await db.query("UPDATE publications SET base_sha = $2 WHERE id = $1", [job.id, base]);
      await this.github.createBranch(branch, base);
      head = base;
    }
    if (head === base) {
      head = await this.github.createCommit(
        branch, base, job.id, changes.map(({ path, contents }) => ({ path, contents })),
      );
    } else {
      const recovered = await this.github.commit(head);
      if (recovered.parents.length !== 1 || recovered.parents[0].sha !== base
          || recovered.commit.message !== `Publicar documentación de Flight7 (${job.id})`
          || recovered.files.length !== changes.length
          || recovered.files.some((file) => !changes.some((item) => item.path === file.filename && item.sha === file.sha))) {
        throw new PublicationConflict("La rama editorial cambió fuera del panel.");
      }
    }
    const pull = await this.github.ensurePullRequest(branch, job.id);
    if (pull.head.sha !== head || pull.base.ref !== this.config.branch) {
      throw new PublicationConflict("La solicitud de revisión ya no coincide con el borrador.");
    }

    await transaction(db, async () => {
      await db.query(`UPDATE publications SET status = 'validating', base_sha = $2, head_sha = $3,
        pull_number = $4, blob_sha = $5, updated_at = now() WHERE id = $1`, [job.id, base, head, pull.number, blobSha]);
      await audit(db, job.id, job.actor, "validating", `PR #${pull.number}`);
    });
  }

  private async prepareFiles(db: PoolClient, job: PublicationRow, base: string): Promise<FileAddition[]> {
    const snapshot = job.snapshot;
    const ids = draftMediaIds(snapshot.markdown);
    if (ids.length > 20) throw new Error("La guía admite hasta 20 capturas nuevas por publicación.");
    const { rows } = ids.length
      ? await db.query<{ id: string; data: Buffer; extension: string }>(
        "SELECT id, data, extension FROM media WHERE id = ANY($1::uuid[])", [ids],
      )
      : { rows: [] };
    if (rows.length !== ids.length) throw new Error("Una captura del borrador ya no está disponible.");

    let totalSize = 0;
    const paths = new Map<string, string>();
    for (const item of rows) {
      if (!/^(png|jpe?g|webp)$/.test(item.extension)) throw new Error("El formato de una captura no está permitido.");
      totalSize += item.data.byteLength;
      paths.set(item.id, `./media/${item.id}.${item.extension}`);
    }
    if (totalSize > 20 * 1024 * 1024) throw new Error("Las capturas de la publicación superan 20 MB.");

    const category = `${docsRoot}/${snapshot.projectSlug}`;
    const frontMatter: Record<string, unknown> = {
      ...snapshot.frontMatter,
      title: snapshot.title,
      slug: `/${snapshot.projectSlug}${snapshot.slug === "index" ? "" : `/${snapshot.slug}`}`,
      sidebar_position: snapshot.sidebarPosition,
    };
    if (snapshot.description.trim()) frontMatter.description = snapshot.description;
    else delete frontMatter.description;
    const source = serializeDocument(frontMatter, rewriteDraftImages(snapshot.markdown, paths));
    const files: FileAddition[] = [{ path: snapshot.path, contents: Buffer.from(source).toString("base64") }];
    if (snapshot.slug === "index" && !await this.github.blobSha(`${category}/_category_.json`, base)) {
      const categoryInfo = JSON.stringify({ label: snapshot.projectTitle, collapsed: false }, null, 2) + "\n";
      files.push({ path: `${category}/_category_.json`, contents: Buffer.from(categoryInfo).toString("base64") });
    }
    for (const media of rows) {
      files.push({ path: `${category}/${paths.get(media.id)!.slice(2)}`, contents: media.data.toString("base64") });
    }
    return files;
  }

  private async validateAndMerge(db: PoolClient, job: PublicationRow) {
    const pull = await this.github.pullRequest(job.pull_number!);
    const head = job.head_sha!;
    if (pull.head.sha !== head || pull.base.ref !== this.config.branch) {
      throw new PublicationConflict("La solicitud de revisión cambió fuera del panel.");
    }
    if (pull.state === "closed" && !pull.merged) {
      throw new PublicationConflict("La solicitud se cerró en GitHub sin publicar.");
    }
    const run = await this.github.latestWorkflow("ci.yml", head, this.branch(job), "pull_request");
    if (!await this.ready(db, job, run, "La compilación o la comprobación de enlaces falló en GitHub.")) return;

    let merged = pull.merge_commit_sha;
    if (!pull.merged) {
      // Configure branch protection to require CI, require base to be up to date and prevent app bypass.
      const latestBase = await this.github.branchHead(this.config.branch);
      if (latestBase !== job.base_sha) {
        throw new PublicationConflict("La rama principal avanzó durante la revisión. Guarda y publica una nueva revisión.");
      }
      merged = await this.github.merge(pull.number, head);
    }
    if (!merged || await this.github.blobSha(job.snapshot.path, merged) !== job.blob_sha) {
      throw new PublicationConflict("GitHub integró una revisión diferente a la guía solicitada.");
    }

    await transaction(db, async () => {
      await db.query("UPDATE documents SET base_blob_sha = $2 WHERE id = $1", [job.document_id, job.blob_sha]);
      await db.query(`UPDATE publications SET status = 'deploying', commit_sha = $2, run_id = NULL,
        run_attempt = NULL, retry_run = false, updated_at = now() WHERE id = $1`, [job.id, merged]);
      await audit(db, job.id, job.actor, "deploying", merged ?? undefined);
    });
  }

  private async verifyDeployment(db: PoolClient, job: PublicationRow) {
    const sha = job.commit_sha!;
    if (job.retry_run && await this.github.branchHead(this.config.branch) !== sha) {
      throw new PublicationConflict("Hay una revisión más reciente en Git. Publica la versión actual de la guía.");
    }
    const run = await this.github.latestWorkflow("deploy-docs.yml", sha, this.config.branch, "push");
    if (!await this.ready(db, job, run, "El VPS no pudo activar y verificar esta revisión.")) return;

    const headers = { "Cache-Control": "no-cache" };
    const marker = await fetch(`${this.verifyOrigin}/flight7-revision`, {
      headers, redirect: "error", signal: AbortSignal.timeout(5_000),
    });
    if (!marker.ok || (await marker.text()).trim() !== sha) {
      throw new PublicationConflict("El VPS sirve una revisión diferente a la solicitada.");
    }
    const route = `/proyectos/${job.snapshot.projectSlug}/${job.snapshot.slug === "index" ? "" : `${job.snapshot.slug}/`}`;
    const page = await fetch(`${this.verifyOrigin}${route}`, {
      method: "HEAD", headers, redirect: "error", signal: AbortSignal.timeout(5_000),
    });
    if (!page.ok || !page.headers.get("content-type")?.startsWith("text/html")) {
      throw new Error("La URL de la guía no respondió en el VPS.");
    }
    const url = new URL(route, this.config.publicOrigin).href;

    await transaction(db, async () => {
      await db.query(
        "UPDATE documents SET published_revision = GREATEST(COALESCE(published_revision, 0), $2) WHERE id = $1",
        [job.document_id, job.revision],
      );
      await db.query(
        "UPDATE publications SET status = 'published', url = $2, updated_at = now() WHERE id = $1", [job.id, url],
      );
      await audit(db, job.id, job.actor, "published", url);
    });
  }

  private async ready(db: PoolClient, job: PublicationRow, run: WorkflowRun | null, failure: string) {
    if (!run || run.status !== "completed" || (job.run_attempt && run.run_attempt < job.run_attempt)) {
      if (Date.now() - job.updated_at.valueOf() > pollLimit) {
        throw new Error("GitHub no confirmó el resultado de la comprobación a tiempo.");
      }
      return false;
    }
    if (run.conclusion === "success") return true;
    if (!job.retry_run) {
      await db.query("UPDATE publications SET run_id = $2, run_attempt = $3 WHERE id = $1",
        [job.id, run.id, run.run_attempt]);
      throw new Error(failure);
    }
    if (Number(job.run_id) !== run.id || run.run_attempt > (job.run_attempt ?? 0)) {
      await db.query("UPDATE publications SET retry_run = false, run_id = $2, run_attempt = $3 WHERE id = $1",
        [job.id, run.id, run.run_attempt]);
      throw new Error(failure);
    }
    await this.github.rerun(run.id);
    await db.query(`UPDATE publications SET retry_run = false, run_attempt = $2, updated_at = now()
      WHERE id = $1`, [job.id, run.run_attempt + 1]);
    return false;
  }

  private branch(job: PublicationRow) {
    return `flight7/docs-${job.id}`;
  }
}
