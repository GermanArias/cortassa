import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
// Cada proceso de prueba usa un archivo distinto dentro de la compilación descartable.
process.env.CORTASSA_DB_PATH = resolve(
  ".next",
  "test-" + randomUUID() + ".sqlite",
);
delete process.env.VERCEL;
