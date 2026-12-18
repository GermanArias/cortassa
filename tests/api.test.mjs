import "./isolated-db.mjs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import assert from "node:assert/strict";
import next from "next";
import { createServer } from "node:http";
import { randomBytes, scryptSync } from "node:crypto";
const password = randomBytes(24).toString("hex");
process.env.JWT_SECRET = randomBytes(48).toString("hex");
for (const i of [1, 2]) {
  const salt = randomBytes(16).toString("hex");
  process.env["USER_" + i + "_HASH"] =
    salt +
    ":" +
    scryptSync(password, salt, 64, {
      N: 131072,
      maxmem: 160 * 1024 ** 2,
    }).toString("hex");
}
test("API en una instancia local aislada", async (t) => {
  const app = next({ dev: false });
  await app.prepare();
  const server = createServer(app.getRequestHandler());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    server.closeAllConnections();
    server.close();
    await app.close();
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  async function call(method, path, code, token, data) {
    const res = await fetch(origin + "/api/" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: "Bearer " + token }),
      },
      body: typeof data === "string" ? data : JSON.stringify(data),
    });
    const raw = await res.text();
    assert.equal(
      res.status,
      code,
      method + " " + path + " " + raw.slice(0, 80),
    );
    if (code === 204) return assert.equal(raw, "");
    const result = JSON.parse(raw);
    if (path.startsWith("tasks") && res.ok) {
      for (const task of result.items ?? [result]) {
        assert.equal(new Date(task.updatedAt).toISOString(), task.updatedAt);
        assert.ok(task.updatedAt >= task.createdAt);
        if (task.status === "Completada") {
          assert.equal(
            new Date(task.completedAt).toISOString(),
            task.completedAt,
          );
          assert.ok(task.completedAt <= task.updatedAt);
        } else assert.equal(task.completedAt, null);
        assert.equal("deletedAt" in task, false);
        // Las comparaciones del contrato original no dependen del reloj.
        delete task.updatedAt;
        delete task.completedAt;
      }
    }
    return result;
  }
  const login = (i) =>
    call("POST", "auth/login", 200, null, {
      username: "UsuarioPrueba" + i,
      password,
    });
  await t.test("Autenticación", async () => {
    await call("GET", "tasks", 401);
    await call("POST", "auth/login", 401, null, {
      username: "UsuarioPrueba1",
      password: "incorrecta",
    });
  });
  const a = (await login(1)).token,
    b = (await login(2)).token;
  await call("GET", "tasks", 401, a + "x");
  await t.test(
    "Cinco tareas por cuenta, sin reposición al volver a entrar",
    async () => {
      const titles = new Set();
      const ids = new Set();
      for (const [i, token] of [
        [1, a],
        [2, b],
      ]) {
        const { items, pagination } = await call("GET", "tasks", 200, token);
        assert.equal(pagination.totalItems, 5);
        assert.deepEqual(
          new Set(items.map((t) => t.status)),
          new Set(["Pendiente", "En proceso", "Completada"]),
        );
        assert.equal(new Set(items.map((t) => t.priority)).size, 3);
        assert.equal(new Set(items.map((t) => t.createdAt)).size, 5);
        for (const item of items) {
          titles.add(item.title);
          ids.add(item.id);
          assert.equal(Boolean(item.comment), item.status === "Completada");
          await call("DELETE", "tasks/" + item.id, 403, i === 1 ? b : a);
          await call("DELETE", "tasks/" + item.id, 204, token);
        }
        assert.deepEqual(
          (await call("GET", "tasks", 200, (await login(i)).token)).items,
          [],
        );
      }
      assert.equal(titles.size, 10);
      assert.equal(ids.size, 10);
    },
  );
  const create = (title, code = 201) =>
    call("POST", "tasks", code, a, { title });
  await t.test("Validación estricta", async () => {
    for (const title of ["     ", " abcd ", "a".repeat(101), null])
      await create(title, 400);
    for (const data of [
      "{",
      " ".repeat(4097),
      { title: "Tarea", status: "Pendiente" },
    ])
      await call("POST", "tasks", 400, a, data);
    await call("DELETE", "tasks/0", 400, a);
  });
  const task = await create("  Tarea  ");
  assert.equal(new Date(task.createdAt).toISOString(), task.createdAt);
  assert.deepEqual(task, {
    createdAt: task.createdAt,
    priority: "Media",
    id: 11,
    title: "Tarea",
    status: "Pendiente",
  });
  const path = "tasks/" + task.id;
  const patch = (data, code = 200) => call("PATCH", path, code, a, data);
  await t.test("Aislamiento", async () => {
    assert.deepEqual((await call("GET", "tasks", 200, b)).items, []);
    await call("PATCH", path, 403, b, { status: "En proceso" });
    await call("DELETE", path, 403, b);
    assert.deepEqual((await call("GET", "tasks", 200, a)).items, [task]);
  });
  const progress = { status: "En proceso" },
    done = { status: "Completada" };
  await t.test("Edición de título autorizada, validada y atómica", async () => {
    await call("PATCH", path, 401, null, { title: "Nuevo" });
    await call("PATCH", path, 403, b, { title: "Nuevo" });
    for (const title of ["     ", " abcd ", "a".repeat(101), null, 12345])
      await patch({ title, priority: "Alta", ...progress }, 400);
    await patch({ title: "Nuevo", priority: "Alta", ...done }, 400);
    await patch({ title: "Nuevo", comment: "antes" }, 400);
    await patch({ comment: "antes" }, 400);
    assert.deepEqual((await call("GET", "tasks", 200, a)).items, [task]);
    assert.deepEqual(await patch({ title: "  Nuevo  " }), {
      ...task,
      title: "Nuevo",
    });
    assert.deepEqual((await call("GET", "tasks?title=nuevo", 200, a)).items, [
      { ...task, title: "Nuevo" },
    ]);
    assert.equal(
      (await call("GET", "tasks?title=tarea", 200, a)).pagination.totalItems,
      0,
    );
    const title = "a".repeat(100);
    assert.deepEqual(await patch({ title, priority: "Alta" }), {
      ...task,
      title,
      priority: "Alta",
    });
  });
  await t.test("Flujo sin saltos y edición hasta completar", async () => {
    for (const data of [done, { ...progress, comment: "antes" }])
      await patch(data, 400);
    assert.deepEqual(
      await patch({ ...progress, title: "Iniciada", priority: "Baja" }),
      {
        ...task,
        ...progress,
        title: "Iniciada",
        priority: "Baja",
      },
    );
    await patch({ comment: "" }, 400);
    assert.equal((await patch({ title: "En revisión" })).title, "En revisión");
    await patch(progress, 400);
    await patch({ ...done, comment: "a".repeat(101) }, 400);
    const completed = await patch({
      ...done,
      title: " Final ",
      priority: "Media",
      comment: " Bien ",
    });
    assert.deepEqual(completed, {
      ...task,
      ...done,
      title: "Final",
      comment: "Bien",
    });
    await patch({ title: "Nuevo" }, 400);
    assert.deepEqual((await call("GET", "tasks", 200, a)).items, [completed]);
    await patch(progress, 400);
    await patch(done, 400);
  });
  await t.test("En completadas solo se edita el comentario", async () => {
    const [before] = (await call("GET", "tasks", 200, a)).items;
    await call("PATCH", path, 403, b, { comment: "ajeno" });
    for (const data of [
      { comment: null },
      { comment: "x".repeat(101) },
      { comment: "otro", priority: "Alta" },
      { comment: "otro", title: "Nuevo" },
      { comment: "otro", ...done },
    ])
      await patch(data, 400);
    assert.deepEqual((await call("GET", "tasks", 200, a)).items, [before]);
    const comment = "x".repeat(100);
    assert.deepEqual(await patch({ comment: " " + comment + " " }), {
      ...before,
      comment,
    });
    for (const empty of ["", "   "]) {
      assert.equal("comment" in (await patch({ comment: empty })), false);
      assert.deepEqual(await patch({ comment: " Editado " }), {
        ...before,
        comment: "Editado",
      });
    }
  });
  await t.test("Eliminación y comentario vacío", async () => {
    await call("DELETE", path, 204, a);
    await call("DELETE", path, 404, a);
    await patch(progress, 404);
    const second = await create("a".repeat(100));
    assert.equal(second.id, 12);
    await call("PATCH", "tasks/12", 200, a, progress);
    assert.ok(
      !(
        "comment" in
        (await call("PATCH", "tasks/12", 200, a, { ...done, comment: "  " }))
      ),
    );
  });
  await call("DELETE", "tasks/12", 204, a);
  await t.test(
    "Prioridad editable, fecha inmutable y cambios atómicos",
    async () => {
      for (const extra of [
        { createdAt: task.createdAt },
        { priority: "Urgente" },
      ])
        await call("POST", "tasks", 400, a, { title: "Prueba", ...extra });
      const item = await create("Informe");
      const url = "tasks/" + item.id;
      const edit = (data, code = 200) => call("PATCH", url, code, a, data);
      for (const data of [
        {},
        { priority: null },
        { priority: "alta" },
        { createdAt: task.createdAt },
        { priority: "Alta", ...done },
      ])
        await edit(data, 400);
      assert.deepEqual((await call("GET", "tasks", 200, a)).items, [item]);
      await call("PATCH", url, 403, b, { priority: "Alta" });
      assert.deepEqual(await edit({ priority: "Alta" }), {
        ...item,
        priority: "Alta",
      });
      await edit({ ...progress, priority: "Baja" });
      assert.deepEqual(await edit({ priority: "Media" }), {
        ...item,
        ...progress,
      });
      assert.deepEqual(
        await edit({ ...done, priority: "Alta", comment: " ok " }),
        { ...item, ...done, priority: "Alta", comment: "ok" },
      );
      await edit({ priority: "Media" }, 400);
      await call("DELETE", url, 204, a);
    },
  );
  const add = (title, priority, token = a) =>
    call("POST", "tasks", 201, token, { title, priority });
  const x = await add("Comprar CAFÉ", "Media");
  const y = await add("Cafetería local", "Alta");
  const z = await add("Granos de café", "Baja");
  const w = await add("Comprar papel", "Alta");
  await add("Otro café", "Alta", b);
  await call("PATCH", "tasks/" + y.id, 200, a, progress);
  await call("PATCH", "tasks/" + z.id, 200, a, progress);
  await call("PATCH", "tasks/" + z.id, 200, a, done);
  const check = async (query, ...expected) =>
    assert.deepEqual(
      (await call("GET", "tasks?" + query, 200, a)).items.map((row) => row.id),
      expected.map((row) => row.id),
    );
  await t.test(
    "OR por campo, AND entre campos, acentos y aislamiento",
    async () => {
      await check("title=AfÉ", x, y, z);
      await check("title=granos&title=papel", z, w);
      await check(
        "status=Pendiente&status=En%20proceso&title=cafe&priority=Media&priority=Alta",
        x,
        y,
      );
      await check("priority=Baja&priority=Media", x, z);
      await check("status=Completada&priority=Alta");
      await check("title=.*");
    },
  );
  await t.test("Orden por fecha y prioridad", async () => {
    await check("", x, y, z, w);
    await check("sortBy=createdAt&order=desc", w, z, y, x);
    await check("sortBy=priority", z, x, y, w);
    await check("sortBy=priority&order=desc", w, y, x, z);
  });
  await t.test("Filtros inválidos", async () => {
    for (const query of [
      "title=%20",
      "title=" + "a".repeat(101),
      "status=Otra",
      "priority=Urgente",
      "sortBy=title",
      "order=asc&order=desc",
      "order=x",
      "extra=x",
    ])
      await call("GET", "tasks?" + query, 400, a);
  });
  const list = (query = "") => call("GET", "tasks?" + query, 200, a);
  await t.test("Página vacía, fuera de rango y tamaño máximo", async () => {
    assert.deepEqual(await list("title=inexistente"), {
      items: [],
      pagination: {
        page: 1,
        pageSize: 10,
        totalItems: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    });
    assert.deepEqual(await list("page=3&pageSize=2"), {
      items: [],
      pagination: {
        page: 3,
        pageSize: 2,
        totalItems: 4,
        totalPages: 2,
        hasNextPage: false,
        hasPreviousPage: true,
      },
    });
    assert.equal((await list("pageSize=100")).items.length, 4);
  });
  await t.test("Paginación inválida", async () => {
    for (const key of ["page", "pageSize"]) {
      for (const value of [
        "",
        "0",
        "-1",
        "1.5",
        "1e1",
        "abc",
        "9007199254740992",
        "1&" + key + "=2",
      ])
        await call("GET", "tasks?" + key + "=" + value, 400, a);
    }
    await call("GET", "tasks?pageSize=101", 400, a);
  });
  await t.test(
    "Filtra y ordena antes de paginar, sin contar tareas ajenas",
    async () => {
      const page = await list(
        "title=cafe&status=Pendiente&status=En%20proceso&sortBy=priority&order=desc&pageSize=1&page=2",
      );
      assert.deepEqual(page.items, [x]);
      assert.deepEqual(page.pagination, {
        page: 2,
        pageSize: 1,
        totalItems: 2,
        totalPages: 2,
        hasNextPage: false,
        hasPreviousPage: true,
      });
    },
  );
  await t.test("Páginas independientes para las tres columnas", async () => {
    const column = (status, page) =>
      list(new URLSearchParams({ status, page, pageSize: 1 }));
    const pending = await column("Pendiente", 1);
    assert.deepEqual(pending.items, [x]);
    assert.deepEqual(pending.pagination, {
      page: 1,
      pageSize: 1,
      totalItems: 2,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });
    const [second, active, completed] = await Promise.all([
      column("Pendiente", 2),
      column("En proceso", 1),
      column("Completada", 1),
    ]);
    assert.deepEqual(second.items, [w]);
    assert.equal(active.items[0].id, y.id);
    assert.equal(completed.items[0].id, z.id);
    for (const result of [active, completed])
      assert.deepEqual(result.pagination, {
        page: 1,
        pageSize: 1,
        totalItems: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      });
    await call("PATCH", "tasks/" + w.id, 200, a, progress);
    assert.deepEqual((await column("Pendiente", 2)).items, []);
    assert.equal((await column("En proceso", 2)).items[0].id, w.id);
    assert.deepEqual(await column("Completada", 1), completed);
  });
  await t.test(
    "Por defecto entrega diez y deja el resto en la página siguiente",
    async () => {
      for (let i = 0; i < 7; i++) await create("Extra " + i);
      const first = await list(),
        last = await list("page=2");
      assert.equal(first.items.length, 10);
      assert.equal(last.items.length, 1);
      assert.equal(
        new Set([...first.items, ...last.items].map((task) => task.id)).size,
        11,
      );
      assert.deepEqual(first.pagination, {
        page: 1,
        pageSize: 10,
        totalItems: 11,
        totalPages: 2,
        hasNextPage: true,
        hasPreviousPage: false,
      });
    },
  );
  await t.test(
    "Catálogos y preferencias aisladas con PATCH parcial",
    async () => {
      for (const route of [
        "settings",
        "catalogs/statuses",
        "catalogs/priorities",
      ])
        await call("GET", route, 401);
      assert.deepEqual(
        (await call("GET", "catalogs/statuses", 200, a)).map((x) => x.name),
        ["Pendiente", "En proceso", "Completada"],
      );
      assert.deepEqual(
        (await call("GET", "catalogs/priorities", 200, a)).map((x) => x.name),
        ["Baja", "Media", "Alta"],
      );
      const defaults = await call("GET", "settings", 200, b);
      const save = (patch, code = 200) =>
        call("PATCH", "settings", code, a, patch);
      const input = {
        theme: "dark",
        defaultView: "board",
        pageSize: 5,
        sortBy: "priority",
        sortOrder: "asc",
        filters: { statuses: ["Pendiente"], priorities: ["Alta"] },
        columns: { Pendiente: 20 },
      };
      const stored = await save(input);
      assert.deepEqual(stored, {
        ...input,
        columns: { Pendiente: 20, "En proceso": 10, Completada: 10 },
      });
      const changed = await save({ filters: { statuses: [] } });
      assert.deepEqual(changed, {
        ...stored,
        filters: { statuses: [], priorities: ["Alta"] },
      });
      for (const patch of [
        {},
        { theme: "x" },
        { columns: { X: 5 } },
        { pageSize: 0 },
        { page: 2 },
        { userId: 2 },
        { filters: { title: "texto" } },
        { filters: { statuses: ["Pendiente", "Pendiente"] } },
        { theme: "light", columns: { Pendiente: 7 } },
      ])
        await save(patch, 400);
      assert.deepEqual(await call("GET", "settings", 200, a), changed);
      assert.deepEqual(await call("GET", "settings", 200, b), defaults);
    },
  );
  await t.test(
    "Integridad del esquema, borrado lógico y transiciones normalizadas",
    async () => {
      const db = new DatabaseSync(process.env.CORTASSA_DB_PATH);
      try {
        assert.equal(
          db
            .prepare(
              "SELECT count(*) n FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'",
            )
            .get().n,
          10,
        );
        assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
        assert.equal(
          db
            .prepare("SELECT count(*) n FROM Tasks WHERE deletedAt IS NOT NULL")
            .get().n,
          13,
        );
        db.exec(
          "DELETE FROM TaskStatusTransitions WHERE fromStatusId=1 AND toStatusId=2",
        );
        await call("PATCH", "tasks/" + x.id, 400, a, progress);
        db.exec("INSERT INTO TaskStatusTransitions VALUES (1,2)");
        db.exec("UPDATE Users SET isActive=0 WHERE username='UsuarioPrueba2'");
        await call("GET", "tasks", 401, b);
      } finally {
        db.close();
      }
    },
  );
  await t.test("Swagger", async () => {
    for (const url of [
      "/api/docs",
      "/docs.js",
      "/swagger/swagger-ui-bundle.js",
      "/swagger/swagger-ui.css",
      "/openapi.json",
    ]) {
      const res = await fetch(origin + url);
      assert.equal(res.status, 200);
      if (url.endsWith("json")) {
        const doc = await res.json();
        const variants =
          doc.paths["/api/tasks/{id}"].patch.requestBody.content[
            "application/json"
          ].schema.oneOf;
        const editComment = variants.find(
          (v) => v.properties.comment && !v.properties.status,
        );
        assert.deepEqual(editComment.required, ["comment"]);
        assert.deepEqual(Object.keys(editComment.properties), ["comment"]);
        for (const variant of variants.filter((v) => v !== editComment)) {
          assert.equal(variant.properties.title.minLength, 5);
          assert.equal(variant.properties.title.maxLength, 100);
        }
        assert.equal(
          variants.find((v) => !v.properties.status && v.properties.title)
            .minProperties,
          1,
        );
        assert.deepEqual(
          doc.paths["/api/tasks"].get.parameters.map((p) => p.name),
          [
            "status",
            "priority",
            "title",
            "sortBy",
            "order",
            "page",
            "pageSize",
          ],
        );
        assert.equal(
          doc.paths["/api/tasks"].get.responses[200].content["application/json"]
            .schema.$ref,
          "#/components/schemas/TaskPage",
        );
        assert.deepEqual(doc.components.schemas.TaskPage.required, [
          "items",
          "pagination",
        ]);
        for (const path of [
          "/api/catalogs/statuses",
          "/api/catalogs/priorities",
          "/api/settings",
        ])
          assert.ok(doc.paths[path].get.responses[200]);
        assert.ok(doc.paths["/api/settings"].patch.responses[400]);
        for (const key of ["priority", "createdAt", "updatedAt", "completedAt"])
          assert.ok(doc.components.schemas.Task.required.includes(key));
      } else await res.arrayBuffer();
    }
  });
});
