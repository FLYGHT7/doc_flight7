import { Router } from "express";
import type { Pool } from "pg";
import { inTransaction } from "../../db/pool.ts";
import { HttpError } from "../../http/errors.ts";
import { asRecord, uuid } from "../../http/input.ts";
import { acceptablePassword, passwordHash } from "./password.ts";

interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "reader";
  active: boolean;
}

const columns = "id, name, email, role, active";

export function normalizeEmail(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)) return undefined;
  return email;
}

export function nameForAccount(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 160 || /\p{Cc}/u.test(value)) {
    throw new HttpError(422, "invalid_name", "Escribe un nombre de hasta 160 caracteres en una línea.");
  }
  return value.trim();
}

export function createUsersRouter(pool: Pool) {
  const router = Router();
  router.get("/", async (_request, response) => {
    const { rows } = await pool.query<User>(`SELECT ${columns} FROM app_users ORDER BY active DESC, name, email`);
    response.json({ users: rows });
  });

  router.post("/", async (request, response) => {
    const body = asRecord(request.body);
    const email = normalizeEmail(body.email);
    const name = nameForAccount(body.name);
    const { role, password } = body;
    if (!email) throw new HttpError(422, "invalid_email", "Escribe un correo electrónico válido.");
    if (role !== "admin" && role !== "reader") throw new HttpError(422, "invalid_role", "El rol debe ser administrador o lector.");
    if (!acceptablePassword(password)) throw new HttpError(422, "invalid_password", "Usa al menos 12 caracteres y hasta 512 bytes.");
    const { rows } = await pool.query<User>(
      `INSERT INTO app_users (email, name, password_hash, role)
       VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING RETURNING ${columns}`,
      [email, name, await passwordHash(password), role],
    );
    if (!rows[0]) throw new HttpError(409, "email_exists", "Ya existe una cuenta con este correo.");
    response.status(201).json({ user: rows[0] });
  });

  router.patch("/:id", async (request, response) => {
    const id = uuid(request.params.id);
    const { active } = asRecord(request.body);
    if (typeof active !== "boolean") throw new HttpError(422, "invalid_active", "Indica si la cuenta debe estar activa.");
    const user = await inTransaction(pool, async (db) => {
      // Serialize role/activation transitions, including attempts from two admins.
      await db.query("SELECT pg_advisory_xact_lock(741031, 2)");
      const current = (await db.query<User>(`SELECT ${columns} FROM app_users WHERE id = $1 FOR UPDATE`, [id])).rows[0];
      if (!current) throw new HttpError(404, "user_not_found", "No se encontró la cuenta.");
      if (current.active === active) return current;
      if (!active && current.role === "admin") {
        const other = await db.query("SELECT 1 FROM app_users WHERE role = 'admin' AND active AND id <> $1 LIMIT 1", [id]);
        if (!other.rowCount) throw new HttpError(409, "last_admin", "Debe quedar al menos una cuenta administradora activa.");
      }
      const changed = await db.query<User>(`UPDATE app_users SET active = $2 WHERE id = $1 RETURNING ${columns}`, [id, active]);
      if (!active) await db.query("DELETE FROM app_sessions WHERE user_id = $1", [id]);
      return changed.rows[0];
    });
    response.json({ user });
  });
  return router;
}
