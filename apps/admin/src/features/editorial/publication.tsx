import { useEffect, useState } from "react";
import { errorMessage } from "../../lib/api-client";
import { editorial, type Document, type Publication } from "./api";

const labels: Record<Publication["status"], string> = {
  queued: "En cola",
  validating: "Validando contenido",
  deploying: "Desplegando en el portal",
  published: "Publicada",
  failed: "Falló la publicación",
  conflict: "El documento publicado cambió",
};

const active = (item?: Publication) =>
  item?.status === "queued" || item?.status === "validating" || item?.status === "deploying";

export function DocumentPublication({
  id,
  revision,
  ready,
  publishedUrl,
  onRestore,
}: {
  id: string;
  revision: number;
  ready: boolean;
  publishedUrl: string | null;
  onRestore: (document: Document) => void;
}) {
  const [items, setItems] = useState<Publication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const latest = items[0];
  const pending = active(latest);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;

    async function load() {
      try {
        const { publications } = await editorial.publications(id, controller.signal);
        if (controller.signal.aborted) return;
        setItems(publications);
        setError("");
        if (active(publications[0])) timer = window.setTimeout(() => void load(), 2500);
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(errorMessage(error));
          if (pending) timer = window.setTimeout(() => void load(), 5000);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [id, refresh, pending]);

  async function submit(retry?: Publication) {
    setBusy(true);
    setError("");
    try {
      const { publication } = retry
        ? await editorial.retryPublication(retry.id)
        : await editorial.publish(id, revision);
      setItems((current) => [publication, ...current.filter((item) => item.id !== publication.id)]);
      setRefresh((value) => value + 1);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const published = items.find((item) => item.status === "published");
  const openUrl = published?.url ?? publishedUrl;
  const revisionPublished = published?.revision === revision;
  const latestFailed = latest?.revision === revision && (latest.status === "failed" || latest.status === "conflict");

  async function restore(publication: Publication) {
    if (!window.confirm(`¿Quieres usar la revisión ${publication.revision} como nuevo borrador?`)) return;
    setBusy(true);
    setError("");
    try {
      const { document } = await editorial.restorePublication(publication.id, revision);
      onRestore(document);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="publication-panel" aria-labelledby="publicacion-titulo">
      <h2 id="publicacion-titulo">Publicación</h2>
      {loading && <p role="status">Consultando el historial…</p>}
      {latest && (
        <div className="publication-status">
          <strong role="status">{labels[latest.status]}</strong>
          <span>Revisión {latest.revision}</span>
          {latest.error && <p className="form-error">{latest.error}</p>}
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="button-row">
        <button
          className="button button-primary"
          type="button"
          onClick={() => void submit()}
          disabled={!ready || busy || loading || pending || revisionPublished || latestFailed}
        >
          {busy ? "Enviando…" : "Publicar"}
        </button>
        {latest?.status === "failed" && latest.revision === revision && (
          <button className="button" type="button" onClick={() => void submit(latest)} disabled={!ready || busy}>
            Reintentar publicación
          </button>
        )}
        {openUrl && <a className="button" href={openUrl} target="_blank" rel="noopener noreferrer">Ver página publicada</a>}
        {error && <button className="button" type="button" onClick={() => setRefresh((value) => value + 1)}>Actualizar estado</button>}
      </div>
      {!ready && <p className="field-note">La publicación usa la última revisión guardada.</p>}
      {items.length > 0 && (
        <details className="publication-history">
          <summary>Ver historial de publicación</summary>
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <span>Revisión {item.revision} · {labels[item.status]}</span>
                <time dateTime={item.updatedAt}>{new Date(item.updatedAt).toLocaleString("es-HN")}</time>
                {item.status === "published" && item.revision !== revision && (
                  <button className="button" type="button" disabled={!ready || busy || pending} onClick={() => void restore(item)}>
                    Recuperar revisión {item.revision}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
