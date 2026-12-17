export const states = ["Pendiente", "En proceso", "Completada"] as const;
export const priorities = ["Baja", "Media", "Alta"] as const;
export type Priority = (typeof priorities)[number];
export type Task = {
  id: number;
  title: string;
  readonly createdAt: string;
  priority: Priority;
  status: (typeof states)[number];
  comment?: string;
};
export type TaskPage = {
  items: Task[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};
export type Change =
  | { comment: string; title?: never; priority?: never; status?: never }
  | { priority: Priority; title?: never; status?: never; comment?: never }
  | { title: string; priority?: Priority; status?: never; comment?: never }
  | {
      status: "En proceso";
      title?: string;
      priority?: Priority;
      comment?: never;
    }
  | {
      status: "Completada";
      title?: string;
      priority?: Priority;
      comment?: string;
    };
export interface Repository {
  list(owner: string): Task[];
  create(owner: string, title: string, priority: Priority): Task;
  get(owner: string, id: number): Task;
  remove(owner: string, id: number): void;
}
export class ApiError extends Error {
  constructor(
    public code: 400 | 401 | 403 | 404,
    message: string,
  ) {
    super(message);
  }
}
