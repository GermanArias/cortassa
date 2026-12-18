import "./isolated-db.mjs";
import { fork } from "node:child_process";
import { once } from "node:events";
import { randomBytes, scryptSync } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import test from "node:test";

const password = randomBytes(24).toString("hex");
const env = { ...process.env, JWT_SECRET: randomBytes(48).toString("hex") };
for (const i of [1, 2]) {
  const salt = randomBytes(16).toString("hex");
  env["USER_" + i + "_HASH"] =
    salt +
    ":" +
    scryptSync(password, salt, 64, {
      N: 131072,
      maxmem: 160 * 1024 ** 2,
    }).toString("hex");
}

async function session(run) {
  const child = fork(new URL("./restart-server.mjs", import.meta.url), [], {
    env,
  });
  const exit = once(child, "exit");
  try {
    const port = await Promise.race([
      once(child, "message").then(([port]) => port),
      exit.then(() => {
        throw new Error("El servidor no arrancó");
      }),
    ]);
    let token;
    async function api(path, method = "GET", body) {
      const res = await fetch("http://127.0.0.1:" + port + "/api/" + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(body),
      });
      assert.ok(res.ok, path + " " + res.status);
      if (res.status !== 204) return res.json();
    }
    token = (
      await api("auth/login", "POST", { username: "UsuarioPrueba1", password })
    ).token;
    await run(api);
  } finally {
    if (child.connected) child.send("close");
    await exit;
  }
}

test("SQLite conserva usuarios, tareas, bajas y preferencias tras reiniciar Node", async () => {
  let saved, preferences;
  await session(async (api) => {
    const demo = (await api("tasks")).items;
    assert.equal(demo.length, 5);
    for (const item of demo) await api("tasks/" + item.id, "DELETE");
    const task = await api("tasks", "POST", { title: "Prueba de reinicio" });
    await api("tasks/" + task.id, "PATCH", { status: "En proceso" });
    saved = await api("tasks/" + task.id, "PATCH", {
      status: "Completada",
      comment: "Antes",
    });
    assert.equal(saved.completedAt, saved.updatedAt);
    preferences = await api("settings", "PATCH", {
      theme: "dark",
      defaultView: "board",
      filters: { statuses: ["Completada"], priorities: ["Alta"] },
      columns: { Completada: 20 },
    });
  });
  // Si se recrearan las cuentas en el arranque, fallaría el login siguiente.
  env.USER_1_HASH = env.USER_2_HASH = "sin inicializar";
  await session(async (api) => {
    assert.deepEqual((await api("tasks")).items, [saved]);
    assert.deepEqual(await api("settings"), preferences);
    const edited = await api("tasks/" + saved.id, "PATCH", {
      comment: "Después",
    });
    assert.equal(edited.completedAt, saved.completedAt);
    assert.ok(edited.updatedAt > saved.updatedAt);
  });
  const db = new DatabaseSync(env.CORTASSA_DB_PATH, { readOnly: true });
  try {
    assert.equal(db.prepare("SELECT count(*) n FROM Tasks").get().n, 11);
    assert.equal(
      db
        .prepare("SELECT count(*) n FROM Tasks WHERE deletedAt IS NOT NULL")
        .get().n,
      5,
    );
    assert.equal(
      db.prepare("SELECT count(*) n FROM SchemaMigrations").get().n,
      2,
    );
  } finally {
    db.close();
  }
});
