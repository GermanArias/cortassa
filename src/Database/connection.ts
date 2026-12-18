import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { migrate } from "./migrations";

const runtime = globalThis as typeof globalThis & {
  cortassaSqlite?: DatabaseSync;
};

export function database() {
  if (runtime.cortassaSqlite) return runtime.cortassaSqlite;
  if (process.env.VERCEL)
    throw new Error(
      "SQLite local requiere disco persistente. No habilitado en Vercel.",
    );
  // La base es un archivo de ejecución local, nunca un recurso del build.
  const file = resolve(
    /*turbopackIgnore: true*/ process.env.CORTASSA_DB_PATH ||
      ".data/cortassa.sqlite",
  );
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  try {
    db.exec(
      "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;",
    );
    transaction(db, () => migrate(db));
    runtime.cortassaSqlite = db;
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

// Ninguna transacción puede mantener un bloqueo mientras espera una operación de red.
export function transaction<T>(
  db: DatabaseSync,
  run: () => T,
  write = true,
): T {
  db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}
