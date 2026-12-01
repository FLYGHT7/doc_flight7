import { useEffect, useState } from "react";
import { checkApiHealth } from "../../lib/api-client";

const messages = {
  pending: "Comprobando conexión…",
  available: "API disponible",
  unavailable: "No se pudo comprobar la conexión con la API.",
};

type Status = keyof typeof messages;

export function HealthPage() {
  const [status, setStatus] = useState<Status>("pending");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(5000)]);

    checkApiHealth(signal)
      .then(() => {
        if (!request.signal.aborted) {
          setStatus("available");
        }
      })
      .catch(() => {
        if (!request.signal.aborted) {
          setStatus("unavailable");
        }
      });

    return () => request.abort();
  }, [attempt]);

  function retry() {
    setStatus("pending");
    setAttempt((previous) => previous + 1);
  }

  return (
    <>
      <h1>Estado de la API</h1>
      <div className="service-row">
        <code>GET /api/health</code>
        <p className={`service-status ${status}`} role="status">
          {messages[status]}
        </p>
      </div>
      <button className="button" type="button" disabled={status === "pending"} onClick={retry}>
        Comprobar conexión
      </button>
    </>
  );
}
