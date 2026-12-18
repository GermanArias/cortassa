import { ApiError, type Task, type Change } from "@/Contract";
export function validateChange(task: Task, input: Change) {
  const commentOnly = input.status === undefined && input.comment !== undefined;
  if (task.status === "Completada" && !commentOnly)
    throw new ApiError(
      400,
      "Solo se puede editar el comentario de una tarea completada",
    );
  if (task.status !== "Completada" && commentOnly)
    throw new ApiError(400, "La tarea todavía no está completada");
}
