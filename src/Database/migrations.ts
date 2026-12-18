import type { DatabaseSync } from "node:sqlite";
import { demoTasks } from "./demo";
import { normalize } from "./text";
import { schema } from "./schema";

function seed(db: DatabaseSync) {
  const now = new Date().toISOString();
  for (const id of [1, 2]) {
    const hash = process.env["USER_" + id + "_HASH"];
    if (!hash || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash))
      throw new Error("Falta ejecutar npm run setup para crear los usuarios.");
    db.prepare(
      "INSERT INTO Users(username,passwordHash,createdAt,updatedAt) VALUES(?,?,?,?)",
    ).run("UsuarioPrueba" + id, hash, now, now);
  }
  db.prepare(
    "INSERT INTO UserSettings(userId,updatedAt) SELECT id,? FROM Users",
  ).run(now);
  db.prepare(
    "INSERT INTO UserColumnSettings(userId,statusId,updatedAt) SELECT u.id,s.id,? FROM Users u CROSS JOIN TaskStatuses s",
  ).run(now);
  const add =
    db.prepare(`INSERT INTO Tasks(userId,statusId,priorityId,title,normalizedTitle,comment,createdAt,updatedAt,completedAt)
VALUES((SELECT id FROM Users WHERE username=?),(SELECT id FROM TaskStatuses WHERE name=?),
(SELECT id FROM TaskPriorities WHERE name=?),?,?,?,?,?,?)`);
  for (const { owner, task: t } of demoTasks()) {
    add.run(
      owner,
      t.status,
      t.priority,
      t.title,
      normalize(t.title),
      t.comment ?? null,
      t.createdAt,
      t.createdAt,
      t.status === "Completada" ? t.createdAt : null,
    );
  }
}

// La conexión mantiene BEGIN IMMEDIATE durante la lectura de versiones y su aplicación.
export function migrate(db: DatabaseSync) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS SchemaMigrations(version INTEGER PRIMARY KEY,name TEXT NOT NULL,appliedAt TEXT NOT NULL) STRICT",
  );
  const migrations = [
    { version: 1, name: "Esquema y catálogos", apply: () => db.exec(schema) },
    {
      version: 2,
      name: "Usuarios, preferencias y tareas iniciales",
      apply: () => seed(db),
    },
  ];
  for (const migration of migrations) {
    if (
      db
        .prepare("SELECT 1 FROM SchemaMigrations WHERE version=?")
        .get(migration.version)
    )
      continue;
    migration.apply();
    db.prepare("INSERT INTO SchemaMigrations VALUES(?,?,?)").run(
      migration.version,
      migration.name,
      new Date().toISOString(),
    );
  }
}
