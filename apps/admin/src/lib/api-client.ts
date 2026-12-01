export async function checkApiHealth(signal: AbortSignal): Promise<void> {
  const response = await fetch("/api/health", {
    headers: { Accept: "application/json" },
    signal,
  });

  if (!response.ok) {
    throw new Error(`La API respondió con HTTP ${response.status}.`);
  }

  const data: unknown = await response.json();

  if (!data || typeof data !== "object" || !("status" in data) || data.status !== "ok") {
    throw new Error("La API devolvió un estado inesperado.");
  }
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const expired = response.status === 401 && error?.error !== "invalid_credentials";
    const message = expired ? "Tu sesión terminó. Vuelve a iniciar sesión." :
      typeof error?.message === "string" ? error.message : `La API respondió con HTTP ${response.status}.`;
    throw new ApiError(response.status, message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

export function send<T>(path: string, method: "POST" | "PUT" | "PATCH", body?: unknown): Promise<T> {
  return request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "No se pudo conectar con el portal. Vuelve a intentarlo.";
}
