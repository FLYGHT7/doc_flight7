import assert from "node:assert/strict";
import test from "node:test";
import { readPortalConfig } from "../src/config/env.ts";
import { acceptablePassword, matchesPassword, passwordHash } from "../src/modules/auth/password.ts";
import { protectWrites, requireAdministrator } from "../src/modules/auth/routes.ts";

test("las claves tienen salts independientes y verifican contra su hash", async () => {
  const password = "Contraseña de prueba con suficiente longitud";
  assert.equal(acceptablePassword("corta"), false);
  assert.equal(acceptablePassword("🙂".repeat(129)), false);
  assert.equal(acceptablePassword(password), true);
  const [first, second] = await Promise.all([passwordHash(password), passwordHash(password)]);
  assert.notEqual(first, second);
  assert.ok(!first.includes(password));
  assert.equal(await matchesPassword(password, first), true);
  assert.equal(await matchesPassword("Clave equivocada", first), false);
  assert.equal(await matchesPassword(password), false);
});

test("solo una sesión administradora pasa el middleware editorial", () => {
  function check(role) {
    let next;
    requireAdministrator({}, { locals: { session: role && { role } } }, (error) => { next = error; });
    return next;
  }
  assert.equal(check(null).status, 401);
  assert.equal(check("reader").status, 403);
  assert.equal(check("admin"), undefined);
});

test("los cambios de sesión y contenido requieren el origen del portal", () => {
  const guard = protectWrites("https://docs.flight7.test");
  function check(method, origin) {
    let next;
    guard({ method, get: () => origin }, {}, (error) => { next = error; });
    return next;
  }
  assert.equal(check("GET"), undefined);
  assert.equal(check("POST", "https://docs.flight7.test"), undefined);
  assert.equal(check("POST").status, 403);
  assert.equal(check("PUT", "https://docs.flight7.test.other").status, 403);
});

test("la configuración de producción requiere HTTPS incluso en localhost", () => {
  assert.equal(readPortalConfig({}), undefined);
  const env = { DATABASE_URL: "postgresql://localhost/flight7", SITE_ORIGIN: "http://127.0.0.1:5173" };
  const development = readPortalConfig(env);
  assert.equal(development.secureCookies, false);
  assert.ok(development.developmentOrigins.includes("http://127.0.0.1:3000"));
  assert.ok(development.developmentOrigins.includes("http://localhost:3000"));
  assert.throws(() => readPortalConfig({ ...env, NODE_ENV: "production" }), /HTTPS/);
  const production = readPortalConfig({ ...env, SITE_ORIGIN: "https://docs.flight7.test/", NODE_ENV: "production" });
  assert.equal(production.secureCookies, true);
  assert.equal(production.developmentOrigins, undefined);
});
