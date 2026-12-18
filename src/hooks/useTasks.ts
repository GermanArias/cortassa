import { useEffect, useState, useRef } from "react";
import {
  useQuery,
  useQueries,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { usePreferences } from "./useProfile";
import { type SettingsPatch, type Task } from "@/Contract";
import { type Filters, tasksApi, type Action } from "@/lib/tasks-api";

export function useTasks(token: string, expire: () => void) {
  const client = useQueryClient();
  const api = tasksApi(token, expire);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    controller.current = new AbortController();
    return () => controller.current?.abort();
  }, []);
  const [page, setPage] = useState(1);
  const { states, settings, save } = usePreferences();
  const size = settings.pageSize;
  const board = settings.defaultView === "board";
  const setBoard = (next: boolean) =>
    save({ defaultView: next ? "board" : "list" });
  const [title, setTitle] = useState("");
  const filters: Filters = {
    ...settings.filters,
    title,
    sortBy: settings.sortBy,
    order: settings.sortOrder,
  };
  function update(next: Filters) {
    const patch: SettingsPatch = {};
    if (next.sortBy !== filters.sortBy) patch.sortBy = next.sortBy;
    if (next.order !== filters.order) patch.sortOrder = next.order;
    for (const key of ["statuses", "priorities"] as const) {
      if (JSON.stringify(next[key]) !== JSON.stringify(filters[key]))
        patch.filters = { ...patch.filters, [key]: next[key] };
    }
    save(patch);
    setTitle(next.title);
    setPage(1);
  }
  const status =
    filters.statuses.length === 1 ? filters.statuses[0] : undefined;
  const list = useQuery({
    queryKey: ["list", page, size, filters],
    enabled: !board,
    queryFn: ({ signal }) => api.list(page, size, filters, signal),
  });
  const counts = useQueries({
    queries: states.map((state) => ({
      queryKey: ["count", state, filters.title, filters.priorities],
      enabled: !board,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.list(1, 1, { ...filters, statuses: [state] }, signal),
      select: (data: Awaited<ReturnType<typeof api.list>>) =>
        data.pagination.totalItems,
    })),
  });
  const last = Math.max(1, list.data?.pagination.totalPages ?? page);
  useEffect(() => {
    if (page > last) setPage(last);
  }, [page, last]);
  const refresh = () => client.invalidateQueries();
  const mutation = useMutation({
    mutationFn: async ({ action, input }: { action: Action; input: unknown }) =>
      api.save(action, input, controller.current!.signal),
    onMutate: async () => {
      if (board) return;
      await client.cancelQueries();
    },
    onSuccess: (_, vars) => {
      if (vars.action.kind === "create") {
        if (!status || status === "Pendiente") setPage(1);
      }
    },
    onSettled: (_, __, { action }) => {
      if (!board) return refresh();
      const affected = [
        action.kind === "create" ? "Pendiente" : action.task.status,
      ];
      if (action.kind === "start") affected.push("En proceso");
      if (action.kind === "complete") affected.push("Completada");
      return client.invalidateQueries({
        predicate: (q) =>
          q.queryKey[0] === "column" &&
          affected.some((s) => s === q.queryKey[1]),
      });
    },
  });
  function navigate(n: number, s: number) {
    setPage(n);
    if (s !== size) save({ pageSize: s });
    window.scrollTo(0, 0);
  }
  return {
    list,
    counts,
    mutation,
    refresh,
    navigate,
    status,
    board,
    setBoard,
    filters,
    update,
    api,
    filter: (s?: Task["status"]) => {
      update({ ...filters, statuses: s ? [s] : [] });
      setPage(1);
    },
    recovering: page > last,
  };
}
