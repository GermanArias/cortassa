import type { TaskPage, Task } from "@/Contract";
import { create, change } from "@/Validation";

export type Status = Task["status"];
export type Filters = {
  statuses: Status[];
  priorities: Task["priority"][];
  title: string;
  sortBy: "priority" | "createdAt";
  order: "desc" | "asc";
};
export const defaults: Filters = {
  statuses: [],
  priorities: [],
  title: "",
  sortBy: "createdAt",
  order: "desc",
};
export type Action =
  | { kind: "create" }
  | { kind: "start" | "complete" | "edit" | "comment" | "delete"; task: Task };
export class TaskError extends Error {
  constructor(public status: number) {
    super(
      (
        {
          400: "Revisá los datos o el estado de la tarea.",
          401: "Tu sesión venció. Volvé a ingresar.",
          403: "No tenés acceso a esta tarea.",
          404: "La tarea ya no está disponible en esta instancia.",
        } as Record<number, string>
      )[status] ??
        "No pudimos confirmar la operación. Actualizá la lista antes de volver a intentar.",
    );
  }
}
export function tasksApi(token: string, expired: () => void) {
  async function request<T>(
    path: string,
    signal: AbortSignal,
    method = "GET",
    body?: unknown,
  ): Promise<T> {
    const res = await fetch("/api/tasks" + path, {
      method,
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + token,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: JSON.stringify(body),
    });
    if (signal.aborted) throw signal.reason;
    if (res.status === 401) expired();
    if (!res.ok) throw new TaskError(res.status);
    return res.status === 204 ? (undefined as T) : res.json();
  }
  return {
    list(page: number, size: number, filters: Filters, signal: AbortSignal) {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(size),
        order: filters.order,
        sortBy: filters.sortBy,
      });
      for (const status of filters.statuses) params.append("status", status);
      for (const priority of filters.priorities)
        params.append("priority", priority);
      if (filters.title) params.set("title", filters.title);
      return request<TaskPage>("?" + params, signal);
    },
    save(action: Action, input: unknown, signal: AbortSignal) {
      if (action.kind === "create")
        return request<Task>("", signal, "POST", create.parse(input));
      const path = "/" + action.task.id;
      return action.kind === "delete"
        ? request<void>(path, signal, "DELETE")
        : request<Task>(path, signal, "PATCH", change.parse(input));
    },
  };
}
