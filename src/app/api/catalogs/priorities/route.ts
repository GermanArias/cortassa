import { authorized } from "@/Endpoints/http";
import { catalog } from "@/RepositorySQLite/catalogs";
/** GET /api/catalogs/priorities con Bearer <JWT>. Lista prioridades activas en orden de presentación. */
export function GET(req: Request) {
  return authorized(req, async () => catalog("priorities"));
}
