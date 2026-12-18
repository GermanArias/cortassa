import { validateChange } from "./taskRules";
import {
  type Repository,
  type Priority,
  type Change,
  type TaskQuery,
} from "@/Contract";
import { repository } from "@/RepositorySQLite/tasks";
export class TaskService {
  constructor(private repo: Repository) {}
  list(owner: number, query: TaskQuery) {
    return this.repo.list(owner, query);
  }
  create(owner: number, input: { title: string; priority: Priority }) {
    return this.repo.create(owner, input.title, input.priority);
  }
  update(owner: number, id: number, input: Change) {
    return this.repo.update(owner, id, input, validateChange);
  }
  remove(owner: number, id: number) {
    return this.repo.remove(owner, id);
  }
}
export const tasks = new TaskService(repository);
