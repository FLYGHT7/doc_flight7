import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PublishingConfig } from "./config.ts";

export interface FileAddition {
  path: string;
  contents: string;
}

interface PullRequest {
  number: number;
  state: "open" | "closed";
  merged?: boolean;
  merge_commit_sha: string | null;
  head: { sha: string; ref: string };
  base: { sha: string; ref: string };
}

export interface WorkflowRun {
  id: number;
  run_attempt: number;
  status: string;
  conclusion: string | null;
  head_sha: string;
  head_branch: string;
  event: string;
}

interface Commit {
  sha: string;
  commit: { message: string };
  parents: { sha: string }[];
  files: { filename: string; sha: string; status: string }[];
}

export class GitHubRequestError extends Error {
  readonly status: number;
  constructor(status: number, context: string) {
    super(`GitHub respondió con HTTP ${status} al ${context}.`);
    this.status = status;
  }
}

const apiOrigin = "https://api.github.com";
const part = (segment: string) => encodeURIComponent(segment);
const path = (segments: string) => segments.split("/").map(part).join("/");

export class GitHub {
  readonly config: PublishingConfig;
  readonly privateKey;
  token: { value: string; expiresAt: number } | null = null;

  constructor(config: PublishingConfig) {
    this.config = config;
    this.privateKey = createPrivateKey(readFileSync(config.privateKeyFile));
  }

  private async request<T>(endpoint: string, authorization: string, init: RequestInit = {}): Promise<T | null> {
    const headers = new Headers({
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${authorization}`,
      "User-Agent": "Flight7-Docs-Publisher",
      "X-GitHub-Api-Version": "2022-11-28",
    });
    if (init.body) headers.set("Content-Type", "application/json");
    const response = await fetch(new URL(endpoint, apiOrigin), {
      ...init,
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 404) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok) {
      await response.body?.cancel();
      // Only a fixed endpoint label is exposed to avoid reflecting tokens, content or URLs.
      throw new GitHubRequestError(response.status, init.method === "POST" ? "crear un recurso" : "consultar el repositorio");
    }
    const body = response.status === 204 ? "" : await response.text();
    return body ? JSON.parse(body) as T : null;
  }

  private async installationToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) return this.token.value;

    const now = Math.floor(Date.now() / 1000);
    const base64 = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url");
    const header = base64({ alg: "RS256", typ: "JWT" });
    const claims = base64({ iss: this.config.appId, iat: now - 60, exp: now + 540 });
    const unsigned = `${header}.${claims}`;
    const jwt = `${unsigned}.${sign("RSA-SHA256", Buffer.from(unsigned), this.privateKey).toString("base64url")}`;
    const result = await this.request<{ token: string; expires_at: string }>(
      `/app/installations/${this.config.installationId}/access_tokens`,
      jwt,
      { method: "POST", body: JSON.stringify({ repositories: [this.config.repository.split("/")[1]] }) },
    );
    if (!result) throw new Error("No se encontró la instalación de la aplicación de GitHub.");
    this.token = { value: result.token, expiresAt: Date.parse(result.expires_at) };
    return result.token;
  }

  private async repo<T>(resource: string, init?: RequestInit): Promise<T | null> {
    const token = await this.installationToken();
    return this.request<T>(`/repos/${this.config.repository}${resource}`, token, init);
  }

  async requirePrivateRepository() {
    // Recheck per job so a visibility change cannot publish documentation to a public repository.
    const repository = await this.repo<{ private: boolean }>("");
    if (!repository?.private) throw new Error("Configura un repositorio privado para la documentación.");
  }

  async branchHead(branch: string): Promise<string | null> {
    const reference = await this.repo<{ object: { sha: string } }>(`/git/ref/heads/${path(branch)}`);
    return reference?.object.sha ?? null;
  }

  async blobSha(file: string, ref: string): Promise<string | null> {
    const item = await this.repo<{ sha: string; type: string }>(
      `/contents/${path(file)}?${new URLSearchParams({ ref })}`,
    );
    if (item && item.type !== "file") throw new Error("La ruta editorial de Git no corresponde a un archivo.");
    return item?.sha ?? null;
  }

  async createBranch(branch: string, sha: string) {
    const reference = await this.repo<{ ref: string }>("/git/refs", {
      method: "POST", body: JSON.stringify({ ref: `refs/heads/${branch}`, sha }),
    });
    if (!reference) throw new Error("No se pudo preparar la rama editorial.");
  }

  async createCommit(branch: string, expectedHeadOid: string, jobId: string, additions: FileAddition[]): Promise<string> {
    const response = await this.request<{
      data?: { createCommitOnBranch?: { commit: { oid: string } } };
      errors?: unknown[];
    }>("/graphql", await this.installationToken(), {
      method: "POST",
      body: JSON.stringify({
        query: `mutation WritePublication($input: CreateCommitOnBranchInput!) {
          createCommitOnBranch(input: $input) { commit { oid } }
        }`,
        variables: {
          input: {
            branch: { repositoryNameWithOwner: this.config.repository, refName: `refs/heads/${branch}` },
            expectedHeadOid,
            message: { headline: `Publicar documentación de Flight7 (${jobId})` },
            fileChanges: { additions },
          },
        },
      }),
    });
    const commit = response?.data?.createCommitOnBranch?.commit.oid;
    if (!commit || response?.errors?.length) {
      throw new Error("GitHub no pudo escribir la publicación en la revisión esperada.");
    }
    return commit;
  }

  async commit(sha: string): Promise<Commit> {
    const result = await this.repo<Commit>(`/commits/${part(sha)}`);
    if (!result) throw new Error("No se encontró la revisión Git de la publicación.");
    return result;
  }

  async ensurePullRequest(branch: string, jobId: string): Promise<PullRequest> {
    const [owner] = this.config.repository.split("/");
    const query = new URLSearchParams({ head: `${owner}:${branch}`, base: this.config.branch, state: "all" });
    const known = await this.repo<PullRequest[]>(`/pulls?${query}`);
    if (known?.length) return known[0];

    const opened = await this.repo<PullRequest>("/pulls", {
      method: "POST",
      body: JSON.stringify({
        head: branch,
        base: this.config.branch,
        title: `Publicar documentación (${jobId})`,
        body: "Revisión de documentación generada por el panel administrativo de Flight7.",
      }),
    });
    if (!opened) throw new Error("No se pudo abrir la solicitud de revisión.");
    return opened;
  }

  async pullRequest(number: number): Promise<PullRequest> {
    const result = await this.repo<PullRequest>(`/pulls/${number}`);
    if (!result) throw new Error("No se encontró la solicitud de revisión.");
    return result;
  }

  async merge(number: number, expectedHead: string): Promise<string> {
    const result = await this.repo<{ merged: boolean; sha: string }>(`/pulls/${number}/merge`, {
      method: "PUT",
      body: JSON.stringify({ sha: expectedHead, merge_method: "squash" }),
    });
    if (!result?.merged) throw new Error("El repositorio aún no permite integrar la publicación.");
    return result.sha;
  }

  async latestWorkflow(workflow: "ci.yml" | "deploy-docs.yml", sha: string, branch: string, event: "pull_request" | "push") {
    const query = new URLSearchParams({ head_sha: sha, branch, event, per_page: "10" });
    const response = await this.repo<{ workflow_runs: WorkflowRun[] }>(
      `/actions/workflows/${part(workflow)}/runs?${query}`,
    );
    return response?.workflow_runs.find((run) => run.head_sha === sha && run.head_branch === branch && run.event === event) ?? null;
  }

  async rerun(runId: number) {
    await this.repo(`/actions/runs/${runId}/rerun`, { method: "POST" });
  }
}
