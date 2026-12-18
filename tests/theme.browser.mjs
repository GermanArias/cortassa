import { clearDemo } from "./demo.mjs";
import test from "node:test";
import next from "next";
import { createServer } from "node:http";
import { chromium, expect } from "@playwright/test";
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
test("CSP, tema, autenticación y gestión de tareas en producción", async (t) => {
  const app = next({ dev: false });
  await app.prepare();
  const server = createServer(app.getRequestHandler());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    server.closeAllConnections();
    server.close();
    await app.close();
  });
  await clearDemo(server, password);
  const browser = await chromium.launch({ channel: "msedge" });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  page.on("console", (m) => {
    if (m.type() === "error")
      console.error(m.location().url, m.text().slice(0, 120));
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  page.on("response", (r) => {
    if (r.status() === 404) console.warn(new URL(r.url()).pathname);
  });
  const policies = [];
  page.on("response", (res) => {
    if (res.url() === origin + "/")
      policies.push(res.headers()["content-security-policy"]);
  });
  const violations = [];
  await page.addInitScript(() =>
    document.addEventListener("securitypolicyviolation", (e) =>
      console.warn(
        "CSP:" +
          [
            e.effectiveDirective,
            e.blockedURI,
            e.sourceFile,
            e.lineNumber,
            e.disposition,
          ],
      ),
    ),
  );
  page.on("console", (m) => {
    if (m.text().startsWith("CSP:")) violations.push(m.text());
  });
  await page.goto(origin);
  const toggle = page.getByRole("button", { name: "Modo oscuro" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");

  expect(policies[0]).toMatch(/'nonce-[^']+'/);
  expect(policies[0]).not.toEqual(policies[1]);
  for (const path of [
    "/api/docs",
    "/api/tasks",
    "/openapi.json",
    "/swagger/swagger-ui.css",
  ]) {
    const res = await page.request.get(origin + path);
    expect(res.headers()["content-security-policy"]).toBe(
      "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
  }
  const user = page.locator("#user"),
    pass = page.locator("#pass");
  await user.fill("UsuarioPrueba1");
  await pass.fill("incorrecta");
  await pass.press("Enter");
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "incorrectos",
  );
  const patches = [];
  let simultaneous = 0,
    maximum = 0;
  await page.route("**/api/settings", async (route) => {
    const request = route.request();
    if (request.method() !== "PATCH") return route.continue();
    patches.push(request.postDataJSON());
    simultaneous++;
    maximum = Math.max(maximum, simultaneous);
    try {
      const response = await route.fetch();
      await route.fulfill({ response });
    } finally {
      simultaneous--;
    }
  });
  for (const i of [1, 2]) {
    const name = "UsuarioPrueba" + i;
    await user.fill(name);
    await pass.fill(password);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.getByRole("status")).toHaveText(name);
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(
      page.getByRole("heading", { name: "Mis tareas", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Ordenar")).toHaveValue("createdAt-desc");
    if (i === 1) {
      await expect(page.getByText("Todavía no hay tareas.")).toBeVisible();
      const click = (name) =>
        page
          .getByRole("button", { name, exact: true })
          .click({ timeout: 5000 });
      const add = async (title) => {
        await click("Nueva tarea");
        await page.getByLabel("Título").fill(title);
        await click("Crear tarea");
        await expect(page.locator("dialog")).toHaveCount(0);
      };
      await click("Nueva tarea");
      await page.getByLabel("Título").fill("abcd");
      await click("Crear tarea");
      await expect(page.locator("dialog")).toContainText("entre 5 y 100");
      await click("Cancelar");
      await add("  Stock  ");
      await expect(page.locator(".taskId")).toHaveText(/^#\d+ ·/);
      await click("Editar tarea Stock");
      await expect(page.locator("#entry")).toHaveValue("Stock");
      await page.locator("#entry").fill("Stock final");
      await page.locator("#priority").selectOption("Alta");
      await click("Confirmar");
      await click("Iniciar");
      await click("Completar");
      await click("Cancelar");
      await click("Completar");
      await page.getByLabel("Comentario opcional").fill("  Verificado  ");
      await click("Confirmar");
      await expect(page.getByText("Verificado")).toBeVisible();
      await expect(page.locator(".badge")).toHaveText("Alta");
      await click("Editar comentario de Stock final");
      await expect(page.locator("#priority")).toHaveCount(0);
      await expect(page.locator("#entry")).toHaveValue("Verificado");
      await page.locator("#entry").fill("Actualizado");
      await click("Confirmar");
      await expect(
        page.getByText("Actualizado", { exact: true }),
      ).toBeVisible();
      await click("Editar comentario de Stock final");
      await page.locator("#entry").fill("");
      await click("Confirmar");
      await expect(page.locator(".comment")).toHaveCount(0);
      await expect(page.locator("progress")).toHaveAttribute("value", "100");
      await click("Completada 1");
      await add("Nueva entrega");
      await click("Limpiar filtro");
      await page.locator("nav select").selectOption("5");
      for (let n = 0; n < 4; n++) await add("Pedido " + n);
      await expect(page.locator("nav .number").first()).toBeHidden();
      await click("Página siguiente");
      await click("Eliminar Stock final");
      await click("Eliminar");
      await expect(page.locator(".pager")).toContainText("1–5 de 5");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.route("**/api/tasks?*", (route) =>
        route.fulfill({ status: 500, body: "error" }),
      );
      await click("Actualizar");
      await expect(page.getByText("Reintentar")).toBeVisible();
      await page.unroute("**/api/tasks?*");
      await click("Reintentar");
      await expect(page.locator(".workspace li")).toHaveCount(5);
      await add("Café especial");
      const reads = [];
      page.on("request", (req) => {
        const url = new URL(req.url());
        if (url.pathname === "/api/tasks" && req.method() === "GET")
          reads.push(url.searchParams);
      });
      await click("Tablero");
      const pending = page.locator('.column[aria-label="Pendiente"]');
      const processColumn = page.locator('.column[aria-label="En proceso"]');
      await expect(pending.locator("li")).toHaveCount(6);
      expect(reads.map((q) => q.get("status"))).toEqual(["Pendiente"]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await click("En proceso");
      await expect(
        processColumn.getByText("No hay tareas en este estado."),
      ).toBeVisible();
      await page.setViewportSize({ width: 1280, height: 800 });
      await expect(page.locator(".column")).toHaveCount(3);
      await expect(pending.locator("li")).toHaveCount(6);
      await expect(page.locator(".column h2")).toHaveText([
        "Pendiente (6)",
        "En proceso (0)",
        "Completada (0)",
      ]);
      reads.length = 0;
      await pending.locator("select").selectOption("5");
      await expect(pending.locator("li")).toHaveCount(5);
      await click("Página siguiente");
      await expect(pending.locator("li")).toHaveCount(1);
      expect(reads.map((q) => q.get("status"))).toEqual([
        "Pendiente",
        "Pendiente",
      ]);
      expect(reads[1].get("page")).toBe("2");
      reads.length = 0;
      await pending.locator("li").dragTo(processColumn, { timeout: 5000 });
      await expect(processColumn.locator("li")).toHaveCount(1);
      await expect(pending.locator("li")).toHaveCount(5);
      expect(reads.map((q) => q.get("status")).sort()).toEqual([
        "En proceso",
        "Pendiente",
        "Pendiente",
      ]);
      await processColumn
        .locator("li")
        .dragTo(page.locator('.column[aria-label="Completada"]'), {
          targetPosition: { x: 60, y: 25 },
          timeout: 5000,
        });
      await click("Cancelar");
      await expect(processColumn.locator("li")).toHaveCount(1);
      await add("Reponer insumos");
      await click("Página siguiente");
      await expect(pending.locator("li")).toHaveCount(1);
      await page.getByLabel("Ordenar").selectOption("createdAt-asc");
      await expect(pending.locator("nav")).toContainText("1–5 de 6");
      await click("Página siguiente");
      await expect(pending.locator("li")).toHaveCount(1);
      reads.length = 0;
      await click("Eliminar Reponer insumos");
      await click("Eliminar");
      await expect(pending.locator("nav")).toContainText("1–5 de 5");
      expect(reads.map((q) => q.get("status"))).toEqual([
        "Pendiente",
        "Pendiente",
      ]);
      await page.getByLabel("Buscar tareas").fill("cafe");
      await expect(pending.locator("li")).toHaveCount(1);
      await page.locator(".controls summary").click();
      for (const text of ["Pendiente", "En proceso", "Alta", "Media"])
        await page.getByRole("checkbox", { name: text }).check();
      await page.getByLabel("Ordenar").selectOption("priority-desc");
      await expect(pending.locator("li")).toHaveCount(1);
      await expect(page.locator(".column")).toHaveCount(2);
      await click("Volver a lista");
      await expect(page.locator(".workspace li")).toHaveCount(1);
      expect(
        reads.some(
          (q) =>
            q.getAll("status").length === 2 &&
            q.getAll("priority").length === 2 &&
            q.get("sortBy") === "priority" &&
            q.get("title") === "cafe",
        ),
      ).toBe(true);
      await toggle.click();
      await click("Tablero");
      await click("Cerrar sesión");
      expect(maximum).toBe(1);
      expect(patches).toContainEqual({ theme: "dark" });
      expect(patches).toContainEqual({ defaultView: "board" });
      expect(patches).toContainEqual({ columns: { Pendiente: 5 } });
      expect(patches).toContainEqual({ pageSize: 5 });
      for (const patch of patches)
        expect(JSON.stringify(patch)).not.toMatch(/"title"|"page"|cafe/);
      await page.setViewportSize({ width: 1280, height: 800 });
    } else {
      await expect(page.getByText("Todavía no hay tareas.")).toBeVisible();
      await page.reload();
    }
    await expect(pass).toHaveValue("");
    await expect(
      page.locator("main > :not(footer)").getByText(name),
    ).toHaveCount(0);
  }
  await user.fill("UsuarioPrueba1");
  await pass.fill(password);
  await pass.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Tablero", exact: true }),
  ).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Buscar tareas")).toHaveValue("");
  await expect(page.getByLabel("Ordenar")).toHaveValue("priority-desc");
  await expect(page.locator(".column")).toHaveCount(2);
  await expect(
    page.locator('.column[aria-label="Pendiente"] select'),
  ).toHaveValue("5");
  await page.locator(".controls summary").click();
  for (const name of ["Pendiente", "En proceso", "Alta", "Media"])
    await expect(
      page.getByRole("checkbox", { name, exact: true }),
    ).toBeChecked();
  await page.getByRole("button", { name: "Volver a lista" }).click();
  await expect(page.locator("nav select")).toHaveValue("5");
  await expect(page.locator(".pager")).toContainText("1–5");
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.goto(origin + "/api/docs");
  await expect(page.locator(".swagger-ui .info")).toBeVisible();
  expect(violations).toEqual([]);
});
