import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import type { CookieOptions, Request, RequestHandler } from "express";
import type { Pool, PoolClient } from "pg";
import type { PortalConfig } from "../../config/env.ts";
import { inTransaction } from "../../db/pool.ts";
import { HttpError } from "../../http/errors.ts";
import { asRecord } from "../../http/input.ts";
import { acceptablePassword, matchesPassword } from "./password.ts";
import { normalizeEmail } from "./users.ts";

export interface Session {
  subject: string;
  name: string;
  role: "admin" | "reader";
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function cookie(request: Request, name: string): string | undefined {
  const value = request.get("cookie")?.split(";")
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith(`${name}=`))?.slice(name.length + 1);
  return value && /^[\w-]{43}$/.test(value) ? value : undefined;
}

export function protectWrites(siteOrigin: string, developmentOrigins: readonly string[] = []): RequestHandler {
  const allowedOrigins = new Set([siteOrigin, ...developmentOrigins]);
  return (request, _response, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && !allowedOrigins.has(request.get("origin") ?? "")) {
      next(new HttpError(403, "invalid_origin", "Send the request from the portal."));
      return;
    }
    next();
  };
}

export const requireAdministrator: RequestHandler = (_request, response, next) => {
  const session: Session | undefined = response.locals.session;
  if (!session) {
    next(new HttpError(401, "authentication_required", "Sign in to continue."));
    return;
  }
  if (session.role !== "admin") {
    next(new HttpError(403, "admin_required", "Your account has read-only access."));
    return;
  }
  next();
};

async function loginAttempts(db: PoolClient, key: string): Promise<number> {
  const { rows } = await db.query<{ attempts: number }>(
    `INSERT INTO login_limits (rate_key, attempts, expires_at)
     VALUES ($1, 1, now() + interval '10 minutes')
     ON CONFLICT (rate_key) DO UPDATE SET
       attempts = CASE WHEN login_limits.expires_at <= now() THEN 1 ELSE LEAST(login_limits.attempts + 1, 1000000) END,
       expires_at = CASE WHEN login_limits.expires_at <= now() THEN excluded.expires_at ELSE login_limits.expires_at END
     RETURNING attempts`,
    [key],
  );
  return rows[0].attempts;
}

export function createAuthentication(pool: Pool, config: PortalConfig) {
  const router = Router();
  const sessionCookie = config.secureCookies ? "__Host-flight7_session" : "flight7_session";
  const cookieOptions: CookieOptions = {
    path: "/", sameSite: "lax", httpOnly: true, secure: config.secureCookies,
  };

  const loadSession: RequestHandler = async (request, response, next) => {
    const token = cookie(request, sessionCookie);
    if (token) {
      const result = await pool.query<Session>(
        `SELECT u.id AS subject, u.name, u.role
         FROM app_sessions s JOIN app_users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active`,
        [hash(token)],
      );
      if (result.rows[0]) response.locals.session = result.rows[0];
      else response.clearCookie(sessionCookie, cookieOptions);
    }
    next();
  };

  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.get("/session", (_request, response) => {
    const session: Session | undefined = response.locals.session;
    response.json({ user: session ? { id: session.subject, name: session.name, role: session.role } : null });
  });

  router.get("/read", (_request, response) => {
    response.sendStatus(response.locals.session ? 204 : 401);
  });

  router.post("/login", async (request, response) => {
    const { email: input, password } = asRecord(request.body);
    const email = normalizeEmail(input);
    if (!email || !acceptablePassword(password)) {
      throw new HttpError(401, "invalid_credentials", "Incorrect email address or password.");
    }
    const accountKey = hash(`email:${email}`);
    const addressKey = hash(`address:${request.ip ?? request.socket.remoteAddress ?? "unknown"}`);
    const allowed = await inTransaction(pool, async (db) => {
      await db.query("DELETE FROM login_limits WHERE expires_at <= now()");
      return await loginAttempts(db, addressKey) <= 40 && await loginAttempts(db, accountKey) <= 8;
    });
    if (!allowed) {
      response.set("Retry-After", "600");
      throw new HttpError(429, "login_throttled", "Espera unos minutos antes de volver a intentar.");
    }

    const found = await pool.query<{ id: string; active: boolean; password_hash: string }>(
      "SELECT id, active, password_hash FROM app_users WHERE email = $1",
      [email],
    );
    const account = found.rows[0];
    const valid = await matchesPassword(password, account?.password_hash);
    if (!valid || !account?.active) throw new HttpError(401, "invalid_credentials", "Incorrect email address or password.");

    const session = randomBytes(32).toString("base64url");
    const old = cookie(request, sessionCookie);
    const user = await inTransaction(pool, async (db) => {
      const active = await db.query<{ id: string; name: string; role: Session["role"] }>(
        "SELECT id, name, role FROM app_users WHERE id = $1 AND active AND password_hash = $2 FOR UPDATE",
        [account.id, account.password_hash],
      );
      if (!active.rows[0]) throw new HttpError(401, "invalid_credentials", "Incorrect email address or password.");
      await db.query("DELETE FROM app_sessions WHERE expires_at <= now() OR token_hash = $1", [old ? hash(old) : null]);
      await db.query(
        "INSERT INTO app_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '8 hours')",
        [hash(session), account.id],
      );
      await db.query("DELETE FROM login_limits WHERE rate_key = $1", [accountKey]);
      return active.rows[0];
    });
    response.cookie(sessionCookie, session, { ...cookieOptions, maxAge: 8 * 60 * 60 * 1000 });
    response.json({ user });
  });

  router.post("/logout", async (request, response) => {
    const token = cookie(request, sessionCookie);
    if (token) await pool.query("DELETE FROM app_sessions WHERE token_hash = $1", [hash(token)]);
    response.clearCookie(sessionCookie, cookieOptions);
    response.sendStatus(204);
  });

  return { router, loadSession };
}
