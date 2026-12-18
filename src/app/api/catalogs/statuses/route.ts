import { authorized } from "@/Endpoints/http";
import { catalog } from "@/RepositorySQLite/catalogs";
/** GET /api/catalogs/statuses con Bearer <JWT>. Lista estados activos en orden de presentación. */
export function GET(req: Request) {
  return authorized(req, async () => catalog("statuses"));
}
