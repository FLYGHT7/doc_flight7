import { createPool, inTransaction } from "./pool.ts";
import { acceptablePassword, passwordHash } from "../modules/auth/password.ts";
import { nameForAccount, normalizeEmail } from "../modules/auth/users.ts";

const connection = process.env.DATABASE_URL;
if (!connection) throw new Error("DATABASE_URL es obligatorio para inicializar la cuenta.");

const pool = createPool(connection);
try {
  const created = await inTransaction(pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(741031, 2)");
    if ((await db.query("SELECT 1 FROM app_users WHERE role = 'admin' LIMIT 1")).rowCount) return false;
    const email = normalizeEmail(process.env.ADMIN_EMAIL);
    const password = process.env.ADMIN_PASSWORD;
    if (!email) {
      throw new Error("Configura un correo electrónico válido en ADMIN_EMAIL de apps/api/.env.");
    }
    if (!acceptablePassword(password)) {
      throw new Error("Configura ADMIN_PASSWORD en apps/api/.env con al menos 12 caracteres y hasta 512 bytes.");
    }
    const name = nameForAccount(process.env.ADMIN_NAME ?? "Administración de Flight7");
    await db.query(
      "INSERT INTO app_users (email, name, password_hash, role, active) VALUES ($1, $2, $3, 'admin', true)",
      [email, name, await passwordHash(password)],
    );
    return true;
  });
  console.log(created ? "Cuenta administradora inicial creada." : "La cuenta inicial ya está configurada.");
} finally {
  await pool.end();
}
