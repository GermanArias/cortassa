import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createClient, type Transaction } from "@libsql/client/web";
import { migrate } from "./migrations";

type Arg = number | string | null;
type Row = Record<string, unknown>;
export interface Session {
  get(sql: string, ...args: Arg[]): Promise<Row | undefined>;
  all(sql: string, ...args: Arg[]): Promise<Row[]>;
  run(
    sql: string,
    ...args: Arg[]
  ): Promise<{ lastInsertRowid?: number | bigint }>;
  exec(sql: string): Promise<void>;
}
type Work<T> = (db: Session) => Promise<T>;
type Runner = <T>(work: Work<T>, write: boolean) => Promise<T>;

function local(): Runner {
  const file = resolve(
    /*turbopackIgnore: true*/ process.env.CORTASSA_DB_PATH ||
      ".data/cortassa.sqlite",
  );
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec(
    "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;",
  );
  const session: Session = {
    async get(sql, ...args) {
      return db.prepare(sql).get(...args);
    },
    async all(sql, ...args) {
      return db.prepare(sql).all(...args);
    },
    async run(sql, ...args) {
      return db.prepare(sql).run(...args);
    },
    async exec(sql) {
      db.exec(sql);
    },
  };
  // Una conexión local no admite dos transacciones simultáneas.
  let tail = Promise.resolve();
  return (work, write) => {
    const pending = tail.then(async () => {
      db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
      try {
        const result = await work(session);
        db.exec("COMMIT");
        return result;
      } catch (error) {
        if (db.isTransaction) db.exec("ROLLBACK");
        throw error;
      }
    });
    tail = pending.then(
      () => {},
      () => {},
    );
    return pending;
  };
}

function remoteSession(tx: Transaction): Session {
  return {
    async get(sql, ...args) {
      return (await tx.execute({ sql, args })).rows[0];
    },
    async all(sql, ...args) {
      return (await tx.execute({ sql, args })).rows;
    },
    async run(sql, ...args) {
      return tx.execute({ sql, args });
    },
    async exec(sql) {
      await tx.executeMultiple(sql);
    },
  };
}

function remote(): Runner {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) throw new Error("Falta configurar Turso");
  const client = createClient({ url, authToken });
  return async (work, write) => {
    const tx = await client.transaction(write ? "write" : "read");
    try {
      const result = await work(remoteSession(tx));
      await tx.commit();
      return result;
    } catch (error) {
      if (!tx.closed) await tx.rollback();
      throw error;
    } finally {
      tx.close();
    }
  };
}

const runtime = globalThis as typeof globalThis & {
  cortassaRunner?: Promise<Runner>;
};
async function initialize() {
  const run = process.env.VERCEL ? remote() : local();
  await run(migrate, true);
  return run;
}

export async function transaction<T>(work: Work<T>, write = true) {
  const run = await (runtime.cortassaRunner ??= initialize().catch((error) => {
    delete runtime.cortassaRunner;
    throw error;
  }));
  return run(work, write);
}
