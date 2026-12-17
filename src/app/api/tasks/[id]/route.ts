import { authorized, body, readId, type Context } from "@/Endpoints/http";
import { change } from "@/Validation";
import { tasks } from "@/Services/tasks";
/** Cambia priority y/o avanza un paso si la tarea propia aún no está completada.
 * title y createdAt son inmutables. Ejemplo: PATCH /api/tasks/1 {"priority":"Alta"}. Solo al completar admite comment de hasta 100 caracteres.
 * Ejemplo: PATCH /api/tasks/1 {"status":"Completada","comment":"Listo"} con Bearer <JWT> desde En proceso.
 */
export function PATCH(req: Request, ctx: Context) {
  return authorized(req, async (owner) =>
    tasks.update(owner, await readId(ctx), await body(req, change)),
  );
}
/** Elimina una tarea propia en cualquier estado por ID entero positivo. Devuelve 204 sin cuerpo.
 * Ejemplo: DELETE /api/tasks/1 con Authorization: Bearer <JWT>.
 */
export function DELETE(req: Request, ctx: Context) {
  return authorized(
    req,
    async (owner) => tasks.remove(owner, await readId(ctx)),
    204,
  );
}
