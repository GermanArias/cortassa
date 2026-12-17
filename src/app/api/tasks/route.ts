import { authorized, body } from "@/Endpoints/http";
import { create, parseFilters } from "@/Validation";
import { tasks } from "@/Services/tasks";
/** Lista únicamente las tareas del titular del JWT, con OR por campo y AND entre campos. Filtra, ordena y pagina.
 * Para Kanban usá un estado por consulta. page empieza en 1 y pageSize admite 1 a 100 (por defecto 10).
 * Ejemplo: GET /api/tasks?status=Pendiente&page=2&pageSize=10 con Authorization: Bearer <JWT>.
 */
export function GET(req: Request) {
  return authorized(req, async (owner) =>
    tasks.list(owner, parseFilters(new URL(req.url).searchParams)),
  );
}
/** Crea una tarea pendiente del titular del JWT. Título de 5 a 100 caracteres tras trim y prioridad opcional (Media por defecto). Fecha UTC automática.
 * Ejemplo: POST /api/tasks {"title":"Comprar leche","priority":"Alta"} con Bearer <JWT>.
 */
export function POST(req: Request) {
  return authorized(
    req,
    async (owner) => tasks.create(owner, await body(req, create)),
    201,
  );
}
