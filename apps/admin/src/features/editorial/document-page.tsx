import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { errorMessage } from "../../lib/api-client";
import { editorial, type Document } from "./api";
import { LoadError } from "./catalog";
import { MarkdownEditor } from "./markdown-editor";
import { DocumentPublication } from "./publication";
import { SignInLink, useSession } from "./session";
import { useDocumentDraft } from "./use-document-draft";

const saveLabels = {
  saved: "Borrador guardado",
  dirty: "Cambios pendientes",
  saving: "Guardando…",
  failed: "Guardado pendiente",
  conflict: "Revisiones en conflicto",
};

export default function DocumentRoute() {
  const { documentId } = useParams();
  const { user } = useSession();
  return documentId && user ? <DocumentLoader key={documentId} id={documentId} userId={user.id} /> : null;
}

function DocumentLoader({ id, userId }: { id: string; userId: string }) {
  const [document, setDocument] = useState<Document>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    editorial.document(id, controller.signal).then(
      ({ document }) => setDocument(document),
      (error: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(error));
      },
    );
    return () => controller.abort();
  }, [id, attempt]);

  if (error) {
    return <LoadError message={error} retry={() => { setError(""); setAttempt((value) => value + 1); }} />;
  }

  if (!document) return <p role="status">Abriendo guía…</p>;
  if (document.editable === false) {
    return (
      <>
        <Link className="back-link" to={`/proyectos/${encodeURIComponent(document.projectId)}`}>Volver a las guías del proyecto</Link>
        <h1>{document.title}</h1>
        <p className="form-error" role="alert">{document.validationError ?? "Esta guía incluye formato incompatible con el editor."}</p>
        <details className="inline-notice"><summary>Consultar Markdown guardado</summary><pre>{document.markdown}</pre></details>
      </>
    );
  }

  return <DocumentPage document={document} userId={userId} />;
}

const previewHead = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Vista previa de la guía</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; img-src 'self'; frame-src https://www.youtube-nocookie.com https://player.vimeo.com; style-src 'unsafe-inline'">
<style>
body { color: #131416; font: 16px/1.6 system-ui, sans-serif; margin: 1.5rem; }
img { max-width: 100%; height: auto; }
iframe { width: min(100%, 720px); height: auto; aspect-ratio: 16 / 9; border: 0; }
a { color: #1b6c80; }
table { border-collapse: collapse; }
td, th { border: 1px solid #a5b0ad; padding: .5rem; text-align: left; }
pre { overflow: auto; padding: 1rem; background: #f2f6f5; }
</style></head><body>`;

function DocumentPage({ document, userId }: { document: Document; userId: string }) {
  const draft = useDocumentDraft(document, userId);
  const [parseError, setParseError] = useState("");
  const [preview, setPreview] = useState<string>();
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [previewSource, setPreviewSource] = useState<string>();

  async function openPreview() {
    setPreviewBusy(true);
    setPreviewError("");
    const markdown = draft.fields.markdown;
    try {
      const { html } = await editorial.preview(document.id, markdown);
      setPreview(`${previewHead}${html}</body></html>`);
      setPreviewSource(markdown);
    } catch (error) {
      setPreviewError(errorMessage(error));
    } finally {
      setPreviewBusy(false);
    }
  }

  function reload() {
    if (window.confirm("¿Quieres reemplazar el borrador de esta pestaña por la última revisión guardada?")) {
      setParseError("");
      void draft.resolveConflict(false);
    }
  }

  function retain() {
    if (window.confirm("¿Quieres guardar los cambios de esta pestaña sobre la última revisión guardada?")) {
      void draft.resolveConflict(true);
    }
  }

  return (
    <div className="document-page">
      <Link className="back-link" to={`/proyectos/${encodeURIComponent(document.projectId)}`}>Volver a las guías del proyecto</Link>
      <div className="page-heading document-heading">
        <div>
          <h1>{draft.saved.title}</h1>
          <p className="save-label" data-phase={draft.phase} role="status">{saveLabels[draft.phase]}</p>
        </div>
        <button className="button" type="button" disabled={previewBusy || Boolean(parseError)} onClick={() => void openPreview()}>
          {previewBusy ? "Preparando vista previa…" : "Vista previa"}
        </button>
      </div>
      {(draft.phase === "conflict" || draft.phase === "failed") && (
        <aside className="inline-notice draft-notice" role="alert">
          <p>{draft.message}</p>
          <div className="button-row">
            {draft.phase === "conflict"
              ? <><button className="button" type="button" onClick={reload}>Cargar versión del servidor</button>
                <button className="button" type="button" onClick={retain}>Conservar mis cambios</button></>
              : <button className="button" type="button" onClick={() => void draft.save()}>Reintentar guardado</button>}
            {draft.message.startsWith("Tu sesión terminó") && <SignInLink documentId={document.id} />}
          </div>
        </aside>
      )}
      <div className="document-layout">
        <div className="document-body">
          <div className="document-fields">
            <label className="field">Título
              <input value={draft.fields.title} maxLength={120} required onChange={(event) => draft.update({ title: event.target.value })} />
            </label>
            <label className="field">Posición en el menú
              <input type="number" min={0} max={9999} value={draft.fields.sidebarPosition} onChange={(event) => {
                const position = event.target.valueAsNumber;
                if (Number.isInteger(position) && position >= 0 && position <= 9999) draft.update({ sidebarPosition: position });
              }} />
            </label>
            <label className="field description-field">Resumen
              <textarea value={draft.fields.description} rows={2} maxLength={280} onChange={(event) => draft.update({ description: event.target.value })} />
            </label>
          </div>
          <section aria-labelledby="contenido-titulo">
            <h2 id="contenido-titulo">Contenido</h2>
            {parseError && (
              <div className="inline-notice" role="alert">
                <p>{parseError}</p>
                <details><summary>Consultar Markdown guardado</summary><pre>{draft.fields.markdown}</pre></details>
              </div>
            )}
            <MarkdownEditor
              key={draft.editorVersion}
              documentId={document.id}
              markdown={draft.fields.markdown}
              onChange={(markdown) => draft.update({ markdown })}
              onParseError={setParseError}
            />
          </section>
          {previewError && <p className="form-error" role="alert">{previewError}</p>}
          {preview && (
            <section className="preview-panel" aria-labelledby="vista-previa-titulo">
              <div className="page-heading">
                <h2 id="vista-previa-titulo">Vista previa privada</h2>
                <button className="button" type="button" onClick={() => setPreview(undefined)}>Cerrar vista previa</button>
              </div>
              {previewSource !== draft.fields.markdown && <p className="field-note">Actualiza la vista previa para ver los últimos cambios.</p>}
              <iframe
                className="preview-frame"
                title="Vista previa privada de la guía"
                sandbox="allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox"
                srcDoc={preview}
              />
            </section>
          )}
        </div>
        <DocumentPublication
          id={document.id}
          revision={draft.saved.revision}
          ready={draft.phase === "saved" && !parseError}
          publishedUrl={draft.saved.publishedUrl}
          onRestore={(restored) => {
            setParseError("");
            setPreview(undefined);
            draft.replaceSaved(restored);
          }}
        />
      </div>
    </div>
  );
}
