import "./swagger.mjs";
import { existsSync, writeFileSync } from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";
if (!existsSync(".env.local")) {
  if (!process.env.TEST_PASSWORD)
    throw new Error(
      "Definí TEST_PASSWORD para inicializar los usuarios. Ver README.",
    );
  const lines = ["JWT_SECRET=" + randomBytes(48).toString("hex")];
  for (const id of [1, 2]) {
    const salt = randomBytes(16).toString("hex");
    const hash = scryptSync(process.env.TEST_PASSWORD, salt, 64, {
      N: 131072,
      maxmem: 160 * 1024 ** 2,
    }).toString("hex");
    lines.push("USER_" + id + "_HASH=" + salt + ":" + hash);
  }
  writeFileSync(".env.local", lines.join("\n") + "\n", {
    flag: "wx",
    mode: 0o600,
  });
}
