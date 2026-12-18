import { clearDemo } from "./demo.mjs";
import AxeBuilder from "@axe-core/playwright";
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
test("Accesibilidad y recuperación", async (t) => {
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
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const failures = [];
  async function audit(name) {
    if (process.env.CAPTURES)
      await page.screenshot({ path: ".next/" + name + ".png", fullPage: true });
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    for (const v of violations) failures.push([name, v.id, v.nodes[0].target]);
  }
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto("http://127.0.0.1:" + server.address().port);
  await audit("login");
  const readme = page.locator(".readme");
  const toggle = readme.locator("summary");
  await expect(toggle).toHaveText("Readme");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(
    readme.getByRole("link", { name: "Repositorio en GitHub" }),
  ).toHaveAttribute("href", "https://github.com/GermanArias/cortassa");
  await audit("readme");
  await toggle.click();
  const loading = Promise.withResolvers();
  await page.route("**/api/tasks?*", async (route) => {
    await loading.promise;
    await route.continue();
  });
  await page.locator("#user").fill("UsuarioPrueba1");
  await page.locator("#pass").fill(password);
  await page.keyboard.press("Enter");
  try {
    await expect(page.getByText("Cargando tareas…")).toBeVisible();
  } finally {
    loading.resolve();
  }

  await expect(page.getByText("Todavía no hay tareas.")).toBeVisible();
  await page.unrouteAll({ behavior: "wait" });
  await button("Nueva tarea").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#entry")).toBeFocused();
  await audit("dialog");
  await page.keyboard.press("Escape");
  await expect(button("Nueva tarea")).toBeFocused();
  async function add(text) {
    await button("Nueva tarea").click();
    await page.locator("#entry").fill(text);
    await button("Crear tarea").click();
    await expect(page.locator("dialog")).toHaveCount(0);
  }
  await add("Renovar vidriera");
  await button("Iniciar").click();
  await button("Completar").click();
  await page.locator("#entry").fill("Listo para apertura");
  await button("Confirmar").click();
  await add("Preparar campaña de verano");
  await button("Iniciar").click();
  await expect(button("Completar")).toBeVisible();
  await add("Reponer stock de fragancias");
  await audit("lista");
  await page.setViewportSize({ width: 1280, height: 800 });
  await audit("lista-desktop");
  await page.setViewportSize({ width: 375, height: 812 });
  await button("Tablero").click();
  await expect(button("Iniciar")).toBeVisible();
  await button("Modo oscuro").click();
  await audit("mobile");
  await page.setViewportSize({ width: 1280, height: 800 });
  await button("Modo oscuro").click();
  await expect(button("Completar")).toBeVisible();
  await audit("desktop");
  await button("Modo oscuro").click();
  await expect(page.locator("main")).toHaveAttribute("data-theme", "dark");
  await audit("desktop-dark");
  await button("Modo oscuro").click();
  await page.setViewportSize({ width: 320, height: 680 });
  await toggle.click();
  await expect(readme.locator("article")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await toggle.click();
  await add("X".repeat(100));
  await expect(page.getByText("X".repeat(100))).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await button("Nueva tarea").click();
  await page.locator("#entry").fill("A".repeat(101));
  await button("Crear tarea").click();
  await expect(page.locator("#field-error")).toBeVisible();
  await page.keyboard.press("Escape");
  for (const status of [403, 404]) {
    await page.route(
      "**/api/tasks/*",
      (route) => route.fulfill({ status, body: "error" }),
      { times: 1 },
    );
    await button("Iniciar").first().click();
    await expect(page.locator(".workspace [role=alert]")).toContainText(
      status === 403 ? "No tenés acceso" : "ya no está disponible",
    );
    await expect(button("Cerrar sesión")).toBeVisible();
  }
  await page.route(
    "**/api/tasks?*",
    (route) => route.abort("internetdisconnected"),
    { times: 1 },
  );
  await button("Actualizar").click();
  await expect(button("Reintentar")).toBeVisible();
  await button("Reintentar").click();
  await expect(page.getByText("X".repeat(100))).toBeVisible();
  await page.route("**/api/tasks?*", (route) =>
    route.fulfill({ status: 401, body: "error" }),
  );
  await button("Actualizar").click();
  await expect(page.locator(".access [role=alert]")).toContainText(
    "sesión venció",
  );
  await expect(page.locator(".workspace")).toHaveCount(0);
  expect(failures).toEqual([]);
});
