import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePreferences } from "@/hooks/useProfile";
import { states as transitions, type Task } from "@/Contract";
import type { Filters, Status, tasksApi } from "@/lib/tasks-api";
import { Pagination } from "./Pagination";
type Props = {
  report: (status: Status, count: number | undefined) => void;
  api: ReturnType<typeof tasksApi>;
  filters: Filters;
  busy: boolean;
  card: (task: Task) => ReactNode;
  advance: (task: Task) => void;
};
export function Board(props: Props) {
  const [mobile, setMobile] = useState(
    () => matchMedia("(max-width:959px)").matches,
  );
  const [tab, select] = useState<Status>("Pendiente");
  const [drag, setDrag] = useState<Task>();
  useEffect(() => {
    const media = matchMedia("(max-width:959px)");
    const resize = () => setMobile(media.matches);
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  const { states } = usePreferences();
  const visible = states.filter(
    (s) => !props.filters.statuses.length || props.filters.statuses.includes(s),
  );
  const active = visible.includes(tab) ? tab : visible[0];
  return (
    <>
      {mobile && (
        <div className="tabs">
          {visible.map((s) => (
            <button
              key={s}
              aria-pressed={active === s}
              onClick={() => select(s)}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="board">
        {visible.map((s) => (
          <Column
            {...props}
            key={s + JSON.stringify(props.filters)}
            status={s}
            visible={!mobile || active === s}
            drag={drag}
            setDrag={setDrag}
          />
        ))}
      </div>
    </>
  );
}
function Column({
  status,
  visible,
  filters,
  api,
  busy,
  card,
  advance,
  drag,
  setDrag,
  report,
}: Props & {
  status: Status;
  visible: boolean;
  drag?: Task;
  setDrag: (task?: Task) => void;
}) {
  const { settings, save } = usePreferences();
  const size = settings.columns[status];
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["column", status, filters, page, size],
    enabled: visible,
    queryFn: ({ signal }) =>
      api.list(page, size, { ...filters, statuses: [status] }, signal),
  });
  const data = query.data;
  const count =
    visible && !query.isError ? data?.pagination.totalItems : undefined;
  useEffect(() => {
    report(status, count);
    return () => report(status, undefined);
  }, [status, count, report]);
  const last = Math.max(1, data?.pagination.totalPages ?? page);
  useEffect(() => {
    if (page > last) setPage(last);
  }, [last, page]);
  if (!visible) return null;
  const allowed =
    !busy &&
    drag &&
    transitions[transitions.indexOf(drag.status) + 1] === status;
  return (
    <section
      aria-label={status}
      className={allowed ? "column target" : "column"}
      onDragOver={(e) => {
        if (allowed) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (allowed && drag) advance(drag);
        setDrag();
      }}
    >
      <h2>
        {status} <small>({data?.pagination.totalItems ?? "…"})</small>
      </h2>
      {query.isError || query.isPaused ? (
        <p role="alert">
          No pudimos cargar esta columna.
          <button onClick={() => void query.refetch()}>Reintentar</button>
        </p>
      ) : !data || page > last ? (
        <p aria-live="polite">Cargando tareas…</p>
      ) : !data.items.length ? (
        <p>
          {filters.title || filters.priorities.length
            ? "Sin coincidencias."
            : "No hay tareas en este estado."}
        </p>
      ) : (
        <>
          <ul key={page + "-" + size} aria-busy={query.isFetching}>
            {data.items.map((task) => (
              <li
                key={task.id}
                draggable={!busy && status !== "Completada"}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  setDrag(task);
                }}
                onDragEnd={() => setDrag()}
              >
                {card(task)}
              </li>
            ))}
          </ul>
          <Pagination
            label={"Páginas de " + status}
            pagination={data.pagination}
            busy={busy || query.isFetching}
            onChange={(n, s) => {
              setPage(n);
              if (s !== size) save({ columns: { [status]: s } });
            }}
          />
        </>
      )}
    </section>
  );
}
