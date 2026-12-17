import { ApiError, type Task, type Repository } from "@/Contract";
import { demoTasks } from "./demo";
class InMemory implements Repository {
  private nextId = 1;
  private tasks = new Map<number, { owner: string; task: Task }>();
  constructor() {
    for (const { owner, task } of demoTasks()) {
      const id = this.nextId++;
      this.tasks.set(id, { owner, task: { id, ...task } });
    }
  }
  list(owner: string) {
    return [...this.tasks.values()]
      .filter((row) => row.owner === owner)
      .map((row) => row.task);
  }
  create(owner: string, title: string, priority: Task["priority"]) {
    const task: Task = {
      id: this.nextId++,
      title,
      priority,
      createdAt: new Date().toISOString(),
      status: "Pendiente",
    };
    this.tasks.set(task.id, { owner, task });
    return task;
  }
  get(owner: string, id: number) {
    const row = this.tasks.get(id);
    if (!row) throw new ApiError(404, "Tarea inexistente");
    if (row.owner !== owner) throw new ApiError(403, "Acceso denegado");
    return row.task;
  }
  remove(owner: string, id: number) {
    this.get(owner, id);
    this.tasks.delete(id);
  }
}
const memory = globalThis as typeof globalThis & { cortassa?: InMemory };
export const repository: Repository = (memory.cortassa ??= new InMemory());
