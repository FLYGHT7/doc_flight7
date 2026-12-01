import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { errorMessage } from "../../lib/api-client";
import { editorial, type DocumentSummary, type Project, type TitleFields } from "./api";

type Collection<T> = { data: T; state: "loading" | "ready" | "error"; error?: string };

function useCollection<T>(initialValue: T, load: (signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<Collection<T>>({ data: initialValue, state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => setResult({ data, state: "ready" }),
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setResult((previous) => ({ data: previous.data, state: "error", error: errorMessage(error) }));
        }
      },
    );
    return () => controller.abort();
  }, [load, attempt]);

  return {
    ...result,
    retry() {
      setResult((previous) => ({ data: previous.data, state: "loading" }));
      setAttempt((value) => value + 1);
    },
  };
}

async function loadProjects(signal: AbortSignal) {
  return (await editorial.projects(signal)).projects;
}

function CreateForm({
  heading,
  button,
  onCreate,
  onClose,
}: {
  heading: string;
  button: string;
  onCreate: (fields: TitleFields) => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    if (!title) {
      setError("Escribe un título.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      await onCreate({ title, description });
    } catch (error) {
      setError(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <form className="form-section" onSubmit={submit}>
      <h2>{heading}</h2>
      <label className="field">Título<input name="title" required maxLength={120} /></label>
      <label className="field">Resumen<textarea name="description" rows={2} maxLength={280} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="button-row">
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Creando…" : button}</button>
        <button className="button" type="button" onClick={onClose} disabled={busy}>Cancelar</button>
      </div>
    </form>
  );
}

export function Projects() {
  const result = useCollection<Project[]>([], loadProjects);
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  async function create(fields: TitleFields) {
    const { document } = await editorial.createProject(fields);
    await navigate(`/documentos/${encodeURIComponent(document.id)}`);
  }

  return (
    <>
      <div className="page-heading">
        <h1>Proyectos</h1>
        {!creating && <button className="button button-primary" type="button" onClick={() => setCreating(true)}>Nuevo proyecto</button>}
      </div>
      {creating && <CreateForm heading="Nuevo proyecto" button="Crear proyecto" onCreate={create} onClose={() => setCreating(false)} />}
      {result.state === "loading" && <p role="status">Cargando proyectos…</p>}
      {result.state === "error" && <LoadError message={result.error} retry={result.retry} />}
      {result.state === "ready" && result.data.length === 0 && <p>Crea un proyecto para empezar a documentar un procedimiento.</p>}
      {result.data.length > 0 && (
        <ul className="index-list" aria-label="Proyectos de documentación">
          {result.data.map((project) => (
            <li key={project.id}>
              <Link to={`/proyectos/${encodeURIComponent(project.id)}`}>
                <strong>{project.title}</strong>
                {project.description && <span>{project.description}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function ProjectDocumentsRoute() {
  const { projectId } = useParams();
  return projectId ? <ProjectDocuments key={projectId} projectId={projectId} /> : null;
}

function ProjectDocuments({ projectId }: { projectId: string }) {
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const [load] = useState(() => async (signal: AbortSignal) => {
    const [projects, { documents }] = await Promise.all([
      loadProjects(signal),
      editorial.documents(projectId, signal),
    ]);
    return { project: projects.find((project) => project.id === projectId), documents };
  });
  const result = useCollection<{ project?: Project; documents: DocumentSummary[] }>({ documents: [] }, load);

  async function create(fields: TitleFields) {
    const { document } = await editorial.createDocument(projectId, fields);
    await navigate(`/documentos/${encodeURIComponent(document.id)}`);
  }

  return (
    <>
      <Link className="back-link" to="/">Volver a proyectos</Link>
      <div className="page-heading">
        <h1>{result.data.project?.title ?? "Guías del proyecto"}</h1>
        {result.state === "ready" && !creating && (
          <button className="button button-primary" type="button" onClick={() => setCreating(true)}>Nueva guía</button>
        )}
      </div>
      {creating && <CreateForm heading="Nueva guía" button="Crear guía" onCreate={create} onClose={() => setCreating(false)} />}
      {result.state === "loading" && <p role="status">Cargando guías…</p>}
      {result.state === "error" && <LoadError message={result.error} retry={result.retry} />}
      {result.state === "ready" && result.data.documents.length === 0 && <p>Añade la primera guía de este proyecto.</p>}
      {result.data.documents.length > 0 && (
        <ul className="index-list" aria-label="Guías del proyecto">
          {result.data.documents.map((item) => (
            <li key={item.id}>
              <Link to={`/documentos/${encodeURIComponent(item.id)}`}>
                <strong>{item.title}</strong>
                {item.description && <span>{item.description}</span>}
              </Link>
              <span className="list-status">{item.publishedUrl ? "Publicada" : "Borrador"}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function LoadError({ message, retry }: { message?: string; retry: () => void }) {
  return (
    <div className="inline-notice" role="alert">
      <span>{message}</span>
      <button className="button" type="button" onClick={retry}>Reintentar</button>
    </div>
  );
}
