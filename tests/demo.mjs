import "./isolated-db.mjs";
import assert from "node:assert/strict";

// Cada prueba tiene su propio servidor local y credenciales efímeras.
export async function clearDemo(server, password) {
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  for (const username of ["UsuarioPrueba1", "UsuarioPrueba2"]) {
    const login = await fetch(base + "auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    assert.equal(login.status, 200);
    const headers = { Authorization: "Bearer " + (await login.json()).token };
    const { items } = await (await fetch(base + "tasks", { headers })).json();
    assert.equal(items.length, 5);
    for (const { id } of items) {
      const res = await fetch(base + "tasks/" + id, {
        headers,
        method: "DELETE",
      });
      assert.equal(res.status, 204);
    }
  }
}
