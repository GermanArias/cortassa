import { authorized, body } from "@/Endpoints/http";
import { getSettings, updateSettings } from "@/RepositorySQLite/settings";
import { settingsPatch } from "@/Validation";
/** GET /api/settings con Bearer <JWT>. Solo devuelve las preferencias del titular. */
export function GET(req: Request) {
  return authorized(req, async (owner) => getSettings(owner));
}
/** PATCH /api/settings {"theme":"dark","filters":{"statuses":["Pendiente"]}} con Bearer <JWT>.
 * Los campos omitidos se conservan. No se admite búsqueda ni número de página. */
export function PATCH(req: Request) {
  return authorized(req, async (owner) =>
    updateSettings(owner, await body(req, settingsPatch)),
  );
}
