import express, { Router } from "express";
import type { Pool } from "pg";
import { HttpError } from "../../http/errors.ts";
import { uuid } from "../../http/input.ts";
import { optimizeImage } from "./image.ts";

export function createMediaRouter(pool: Pool, bin: string) {
  const router = Router();

  router.post("/", express.raw({ type: ["image/png", "image/jpeg", "image/webp"], limit: "6mb", inflate: false }), async (request, response) => {
    if (!Buffer.isBuffer(request.body) || !request.body.length) {
      throw new HttpError(415, "unsupported_image", "Selecciona una captura JPEG, PNG o WebP.");
    }
    const type = request.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    const bytes = await optimizeImage(bin, request.body, type);
    const { rows } = await pool.query<{ id: string }>(
      "INSERT INTO media (content_type, extension, data) VALUES ('image/webp', 'webp', $1) RETURNING id",
      [bytes],
    );
    const { id } = rows[0];
    response.status(201).json({ id, url: `/api/media/${id}` });
  });

  router.get("/:id", async (request, response) => {
    const { rows } = await pool.query<{ content_type: string; data: Buffer }>(
      "SELECT content_type, data FROM media WHERE id = $1", [uuid(request.params.id)],
    );
    const image = rows[0];
    if (!image) throw new HttpError(404, "media_not_found", "No se encontró la captura.");
    response.set({
      "Content-Type": image.content_type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    }).send(image.data);
  });

  return router;
}
