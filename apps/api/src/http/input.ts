import { HttpError } from "./errors.ts";

export function uuid(value: string | string[] | undefined): string {
  if (typeof value !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)) {
    throw new HttpError(400, "invalid_identifier", "The identifier is invalid.");
  }
  return value;
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "invalid_body", "The request data is invalid.");
  }
  return value as Record<string, unknown>;
}
