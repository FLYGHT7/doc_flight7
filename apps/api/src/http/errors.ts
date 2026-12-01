import type { ErrorRequestHandler } from "express";

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const sendError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  if (error instanceof HttpError) {
    response.status(error.status).json({ error: error.code, message: error.message });
    return;
  }
  if (isErrorType(error, "entity.too.large")) {
    response.status(413).json({ error: "too_large", message: "El contenido supera el tamaño permitido." });
    return;
  }
  if (isErrorType(error, "entity.parse.failed")) {
    response.status(400).json({ error: "invalid_json", message: "La solicitud contiene JSON inválido." });
    return;
  }
  if (isErrorType(error, "encoding.unsupported") || isErrorType(error, "charset.unsupported")) {
    response.status(415).json({ error: "unsupported_encoding", message: "La codificación de la solicitud no es compatible." });
    return;
  }
  const sqlState = error && typeof error === "object" && "code" in error && typeof error.code === "string" &&
    /^[0-9A-Z]{5}$/.test(error.code) ? error.code : undefined;
  console.error("Error inesperado de la API", error instanceof Error ? error.name : typeof error, sqlState ?? "");
  response.status(500).json({ error: "server_error", message: "No se pudo completar la operación." });
};

function isErrorType(error: unknown, type: string): boolean {
  return typeof error === "object" && error !== null && "type" in error && error.type === type;
}
