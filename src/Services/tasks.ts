import {
  ApiError,
  states,
  priorities,
  type Change,
  type TaskPage,
  type Repository,
  type Priority,
} from "@/Contract";
import { repository } from "@/RepositoryInMemory";
import type { parseFilters } from "@/Validation";
function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
export class TaskService {
  constructor(private repo: Repository) {}
  list(owner: string, query: ReturnType<typeof parseFilters>): TaskPage {
    const titles = query.title?.map(normalize);
    const statuses = query.status && new Set(query.status);
    const prioritiesSelected = query.priority && new Set(query.priority);
    const results = this.repo.list(owner).filter((task) => {
      if (statuses && !statuses.has(task.status)) return false;
      if (prioritiesSelected && !prioritiesSelected.has(task.priority))
        return false;
      if (!titles) return true;
      const normalized = normalize(task.title);
      return titles.some((term) => normalized.includes(term));
    });
    const { page, pageSize } = query;
    const totalItems = results.length;
    const totalPages = Math.ceil(totalItems / pageSize);
    const pagination = {
      page,
      pageSize,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    };
    if (page > totalPages) return { items: [], pagination };
    const direction = query.order === "asc" ? 1 : -1;
    results.sort((a, b) => {
      const priorityDiff =
        query.sortBy === "priority"
          ? priorities.indexOf(a.priority) - priorities.indexOf(b.priority)
          : 0;
      const dateDiff =
        a.createdAt === b.createdAt ? 0 : a.createdAt < b.createdAt ? -1 : 1;
      return direction * (priorityDiff || dateDiff || a.id - b.id);
    });
    const start = (page - 1) * pageSize;
    return { items: results.slice(start, start + pageSize), pagination };
  }
  create(owner: string, input: { title: string; priority: Priority }) {
    return this.repo.create(owner, input.title, input.priority);
  }
  update(owner: string, id: number, input: Change) {
    const task = this.repo.get(owner, id);
    if (input.status === undefined && input.comment !== undefined) {
      if (task.status !== "Completada")
        throw new ApiError(
          400,
          "Solo se puede editar el comentario de una tarea completada",
        );
      if (input.comment) task.comment = input.comment;
      else delete task.comment;
      return task;
    }
    if (
      task.status === "Completada" ||
      (input.status && states[states.indexOf(task.status) + 1] !== input.status)
    )
      throw new ApiError(400, "Transición inválida o tarea completada");
    if (input.title !== undefined) task.title = input.title;
    if (input.priority) task.priority = input.priority;
    if (input.status) task.status = input.status;
    if (input.comment) task.comment = input.comment;
    return task;
  }
  remove(owner: string, id: number) {
    this.repo.remove(owner, id);
  }
}
export const tasks = new TaskService(repository);
