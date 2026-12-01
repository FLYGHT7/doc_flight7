import { request, send } from "../../lib/api-client";

export type User = { id: string; name: string; role: "admin" | "reader" };
export type Account = User & { email: string; active: boolean };

export type Project = {
  id: string;
  slug: string;
  title: string;
  description: string;
};

export type TitleFields = Pick<Project, "title" | "description">;

export type DocumentSummary = TitleFields & {
  id: string;
  projectId: string;
  slug: string;
  path: string;
  revision: number;
  publishedUrl: string | null;
};

export type DraftFields = TitleFields & {
  sidebarPosition: number;
  markdown: string;
};

export type Document = DocumentSummary & DraftFields & {
  updatedAt: string;
  editable: boolean;
  validationError: string | null;
};

export type Publication = {
  id: string;
  documentId: string;
  revision: number;
  status: "queued" | "validating" | "deploying" | "published" | "failed" | "conflict";
  error: string | null;
  commitSha: string | null;
  url: string | null;
  createdAt: string;
  updatedAt: string;
};

export const docsUrl = import.meta.env.DEV
  ? import.meta.env.VITE_DOCS_URL || `http://${window.location.hostname}:3000/`
  : "/";

const projectPath = (id: string) => `/projects/${encodeURIComponent(id)}`;
const documentPath = (id: string) => `/documents/${encodeURIComponent(id)}`;

export const editorial = {
  session: (signal?: AbortSignal) => request<{ user: User | null }>("/auth/session", { signal }),
  login: (email: string, password: string) => send<{ user: User }>("/auth/login", "POST", { email, password }),
  logout: () => send<void>("/auth/logout", "POST"),
  users: (signal?: AbortSignal) => request<{ users: Account[] }>("/users", { signal }),
  createUser: (account: { name: string; email: string; password: string; role: User["role"] }) =>
    send<{ user: Account }>("/users", "POST", account),
  setUserActive: (id: string, active: boolean) =>
    send<{ user: Account }>(`/users/${encodeURIComponent(id)}`, "PATCH", { active }),
  projects: (signal?: AbortSignal) => request<{ projects: Project[] }>("/projects", { signal }),
  createProject: (fields: TitleFields) => send<{ project: Project; document: Document }>("/projects", "POST", fields),
  documents: (projectId: string, signal?: AbortSignal) =>
    request<{ documents: DocumentSummary[] }>(`${projectPath(projectId)}/documents`, { signal }),
  createDocument: (projectId: string, fields: TitleFields) =>
    send<{ document: Document }>(`${projectPath(projectId)}/documents`, "POST", fields),
  document: (id: string, signal?: AbortSignal) => request<{ document: Document }>(documentPath(id), { signal }),
  save: (id: string, revision: number, fields: DraftFields) =>
    send<{ document: Document }>(documentPath(id), "PUT", { ...fields, revision }),
  preview: (id: string, markdown: string) => send<{ html: string }>(`${documentPath(id)}/preview`, "POST", { markdown }),
  upload: (file: File) => request<{ id: string; url: string }>("/media", {
    method: "POST",
    headers: { "Content-Type": file.type },
    body: file,
  }),
  publications: (id: string, signal?: AbortSignal) =>
    request<{ publications: Publication[] }>(`/publications?documentId=${encodeURIComponent(id)}`, { signal }),
  publish: (documentId: string, revision: number) =>
    send<{ publication: Publication }>("/publications", "POST", { documentId, revision }),
  retryPublication: (id: string) =>
    send<{ publication: Publication }>(`/publications/${encodeURIComponent(id)}/retry`, "POST"),
  restorePublication: (id: string, revision: number) =>
    send<{ document: Document }>(`/publications/${encodeURIComponent(id)}/restore`, "POST", { revision }),
};
