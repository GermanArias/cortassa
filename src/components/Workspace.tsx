import { Board } from "./Board";
import { Controls } from "./Controls";
import { defaults } from "@/lib/tasks-api";
import type { Task } from "@/Contract";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Plus, RefreshCw, Trash2, CalendarDays, LogOut } from "lucide-react";
import type { Session } from "@/lib/auth";
import { states } from "@/Contract";
import { TaskError, type Action } from "@/lib/tasks-api";
import { useTasks } from "@/hooks/useTasks";
import { TaskDialog } from "./TaskDialog";
import { Pagination } from "./Pagination";
type Props = { session: Session; logout: (expired: boolean) => void };
export default function Workspace(props: Props) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false, gcTime: 0 },
          mutations: { retry: false, networkMode: "always" },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <TaskList {...props} />
    </QueryClientProvider>
  );
}
const normalize = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const date = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
});
function TaskList({ session, logout }: Props) {
  const {
    list,
    counts,
    mutation,
    refresh,
    navigate,
    status,
    filter,
    recovering,
    board,
    setBoard,
    filters,
    update,
    api,
  } = useTasks(session.token, () => logout(true));
  const [dialog, open] = useState<Action | null>(null);
  const [notice, notify] = useState("");
  const busy = mutation.isPending;
  const error =
    mutation.error instanceof TaskError
      ? mutation.error.message
      : mutation.error
        ? "No se pudo confirmar el cambio. Verificá la lista antes de repetirlo."
        : "";
  function save(action: Action, input: unknown) {
    notify("");
    mutation.mutate(
      { action, input },
      {
        onSuccess: (saved) => {
          open(null);
          notify(
            action.kind === "create" &&
              saved &&
              ((filters.statuses.length &&
                !filters.statuses.includes(saved.status)) ||
                (filters.priorities.length &&
                  !filters.priorities.includes(saved.priority)) ||
                !normalize(saved.title).includes(normalize(filters.title)))
              ? "Tarea creada fuera del filtro activo."
              : {
                  create: "Tarea creada.",
                  delete: "Tarea eliminada.",
                  priority: "Prioridad actualizada.",
                  start: "Tarea iniciada.",
                  complete: "Tarea completada.",
                }[action.kind],
          );
        },
      },
    );
  }
  function show(action: Action | null) {
    mutation.reset();
    notify("");
    open(action);
  }
  const total = counts.every((c) => c.isSuccess)
    ? counts.reduce((n, c) => n + (c.data ?? 0), 0)
    : undefined;
  const percent = total ? Math.round((100 * (counts[2].data ?? 0)) / total) : 0;
  const data = list.data;
  function card(task: Task) {
    return (
      <>
        <div className="details">
          <strong>{task.title}</strong>
          <time dateTime={task.createdAt}>
            <CalendarDays />
            {date.format(new Date(task.createdAt))}
          </time>
          {task.comment && <p className="comment">{task.comment}</p>}
        </div>
        <span>{task.status}</span>
        <button
          className="badge"
          data-level={task.priority}
          aria-label={"Prioridad " + task.priority}
          title={
            task.status === "Completada"
              ? "Prioridad final"
              : "Cambiar prioridad"
          }
          disabled={busy || task.status === "Completada"}
          onClick={() => show({ kind: "priority", task })}
        >
          {task.priority}
        </button>
        {task.status === "Pendiente" ? (
          <button
            disabled={busy}
            onClick={() =>
              save({ kind: "start", task }, { status: "En proceso" })
            }
          >
            Iniciar
          </button>
        ) : task.status === "En proceso" ? (
          <button
            disabled={busy}
            onClick={() => show({ kind: "complete", task })}
          >
            Completar
          </button>
        ) : null}
        <button
          disabled={busy}
          aria-label={"Eliminar " + task.title}
          onClick={() => show({ kind: "delete", task })}
        >
          <Trash2 />
        </button>
      </>
    );
  }
  return (
    <section className="workspace">
      <header>
        <div className="brand" role="img" aria-label="Cortassa Perfumerías" />
        <span role="status">{session.username}</span>
        <button onClick={() => logout(false)} aria-label="Cerrar sesión">
          <LogOut />
          <span>Cerrar sesión</span>
        </button>
      </header>
      <div className="toolbar">
        <h1>{board ? "Tablero" : "Mis tareas"}</h1>
        <button
          disabled={busy}
          onClick={() => {
            show(null);
            setBoard(!board);
          }}
        >
          {board ? "Volver a lista" : "Tablero"}
        </button>
        <button
          aria-label="Actualizar"
          disabled={busy || list.isFetching}
          onClick={() => {
            show(null);
            void refresh();
          }}
        >
          <RefreshCw />
        </button>
        <button
          className="solid"
          disabled={busy}
          onClick={() => show({ kind: "create" })}
        >
          <Plus />
          Nueva tarea
        </button>
      </div>
      <Controls
        value={filters}
        busy={busy}
        change={(next) => {
          notify("");
          update(next);
        }}
      />
      {!board && (
        <>
          <div className="metrics">
            {[undefined, ...states].map((s, i) => (
              <button
                key={s ?? "all"}
                disabled={busy}
                aria-pressed={
                  s ? filters.statuses.includes(s) : !filters.statuses.length
                }
                onClick={() => {
                  notify("");
                  filter(s);
                }}
              >
                {s ?? "Todas"} <b>{(s ? counts[i - 1].data : total) ?? "—"}</b>
              </button>
            ))}
          </div>
          {total !== undefined && (
            <label className="meter">
              Progreso general <progress value={percent} max={100} />
              {percent}%
            </label>
          )}
          {counts.some((c) => c.isError) && (
            <p role="alert">No se pudieron actualizar los totales.</p>
          )}
        </>
      )}
      <div aria-live="polite">
        {notice}
        {notice.includes("filtro") && (
          <button
            onClick={() => {
              update(defaults);
              notify("");
            }}
          >
            Limpiar filtro
          </button>
        )}
      </div>
      {!dialog && error && <p role="alert">{error}</p>}
      {board ? (
        <Board
          api={api}
          filters={filters}
          busy={busy}
          card={card}
          advance={(task) =>
            task.status === "Pendiente"
              ? save({ kind: "start", task }, { status: "En proceso" })
              : show({ kind: "complete", task })
          }
        />
      ) : list.isError || list.isPaused ? (
        <p role="alert">
          No pudimos cargar tus tareas.{" "}
          <button onClick={() => void refresh()}>Reintentar</button>
        </p>
      ) : !data || recovering ? (
        <p aria-live="polite">Cargando tareas…</p>
      ) : !data.items.length ? (
        <p className="empty">
          {status ||
          filters.statuses.length ||
          filters.priorities.length ||
          filters.title
            ? "Sin coincidencias."
            : "Todavía no hay tareas."}
        </p>
      ) : (
        <>
          <ul aria-busy={list.isFetching}>
            {data.items.map((task) => (
              <li key={task.id}>{card(task)}</li>
            ))}
          </ul>
          <Pagination
            label="Mis tareas"
            pagination={data.pagination}
            busy={busy || list.isFetching}
            onChange={navigate}
          />
        </>
      )}
      <p>
        Almacenamiento temporal · Las tareas pueden perderse al cambiar o
        reiniciar la instancia.
      </p>
      {dialog && (
        <TaskDialog
          action={dialog}
          close={() => show(null)}
          save={(input) => save(dialog, input)}
          busy={busy}
          error={error}
        />
      )}
    </section>
  );
}
