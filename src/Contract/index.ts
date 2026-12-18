export const states = ["Pendiente", "En proceso", "Completada"] as const;
export const priorities = ["Baja", "Media", "Alta"] as const;
export type Priority = (typeof priorities)[number];
export type Task = {
  id: number;
  title: string;
  readonly createdAt: string;
  updatedAt: string;
  completedAt: string | null;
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
export type CatalogItem = {
  id: number;
  code: string;
  name: string;
  displayOrder: number;
};
export type Settings = {
  theme: "light" | "dark";
  defaultView: "list" | "board";
  pageSize: number;
  sortBy: "createdAt" | "priority";
  sortOrder: "asc" | "desc";
  filters: { statuses: Task["status"][]; priorities: Priority[] };
  columns: Record<Task["status"], number>;
};
export type SettingsPatch = Partial<Omit<Settings, "filters" | "columns">> & {
  filters?: Partial<Settings["filters"]>;
  columns?: Partial<Settings["columns"]>;
};
export type TaskQuery = {
  status?: Task["status"][];
  priority?: Priority[];
  title?: string[];
  page: number;
  pageSize: number;
  sortBy: Settings["sortBy"];
  order: Settings["sortOrder"];
};
export interface Repository {
  list(owner: number, query: TaskQuery): Promise<TaskPage>;
  create(owner: number, title: string, priority: Priority): Promise<Task>;
  update(
    owner: number,
    id: number,
    change: Change,
    validate: (current: Task, change: Change) => void,
  ): Promise<Task>;
  remove(owner: number, id: number): Promise<void>;
}
export class ApiError extends Error {
  constructor(
    public code: 400 | 401 | 403 | 404,
    message: string,
  ) {
    super(message);
  }
}
