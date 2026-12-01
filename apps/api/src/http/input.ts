import { HttpError } from "./errors.ts";

export function uuid(value: string | string[] | undefined): string {
  if (typeof value !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)) {
    throw new HttpError(400, "invalid_identifier", "El identificador no es válido.");
  }
  return value;
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "invalid_body", "Los datos de la solicitud no son válidos.");
  }
  return value as Record<string, unknown>;
}
