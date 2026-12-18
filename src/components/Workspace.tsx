import { Board } from "./Board";
import { Controls } from "./Controls";
import { defaults } from "@/lib/tasks-api";
import type { Task } from "@/Contract";
import { useCallback, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Plus,
  RefreshCw,
  Trash2,
  Pencil,
  CalendarDays,
  LogOut,
  Columns3,
  List,
} from "lucide-react";
import type { Session } from "@/lib/auth";
import { usePreferences } from "@/hooks/useProfile";
import { TaskError, type Action } from "@/lib/tasks-api";
import { useTasks } from "@/hooks/useTasks";
import { TaskDialog } from "./TaskDialog";
import { Pagination } from "./Pagination";
type Props = {
  saving: boolean;
  saveError: boolean;
  retry: () => void;
  session: Session;
  logout: (expired: boolean) => void;
};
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
function TaskList({ session, logout, saving, saveError, retry }: Props) {
  const { states } = usePreferences();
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
                  edit: "Tarea actualizada.",
                  comment: "Comentario actualizado.",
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
  const [columnCounts, setColumnCounts] = useState<
    Partial<Record<Task["status"], number>>
  >({});
  const report = useCallback(
    (state: Task["status"], count: number | undefined) =>
      setColumnCounts((prev) =>
        prev[state] === count ? prev : { ...prev, [state]: count },
      ),
    [],
  );
  const totals = states.map((state, i) =>
    board ? columnCounts[state] : counts[i].data,
  );
  const total = totals.every((n) => n !== undefined)
    ? totals.reduce((a, b) => a + b, 0)
    : undefined;
  const done = totals[states.indexOf("Completada")] ?? 0;
  const percent = total ? Math.round((100 * done) / total) : 0;
  const data = list.data;
  function card(task: Task) {
    return (
      <>
        <div className="details">
          <strong>
            <span className="taskId">#{task.id} · </span>
            <span>{task.title}</span>
          </strong>
          {task.comment && <p className="comment">{task.comment}</p>}
        </div>
        <time dateTime={task.createdAt}>
          <CalendarDays aria-hidden="true" />
          {date.format(new Date(task.createdAt))}
        </time>
        <div className="taskValue">
          <small>Estado</small>
          <span data-state={task.status}>{task.status}</span>
        </div>
        <div className="taskValue">
          <small>Prioridad</small>
          <span className="badge" data-level={task.priority}>
            {task.priority}
          </span>
        </div>
        <div className="taskActions">
          <button
            disabled={busy}
            title={
              task.status === "Completada"
                ? "Editar comentario"
                : "Editar tarea"
            }
            aria-label={
              (task.status === "Completada"
                ? "Editar comentario de "
                : "Editar tarea ") + task.title
            }
            onClick={() =>
              show({
                kind: task.status === "Completada" ? "comment" : "edit",
                task,
              })
            }
          >
            <Pencil aria-hidden="true" />
          </button>{" "}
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
            <Trash2 aria-hidden="true" />
          </button>
        </div>
      </>
    );
  }
  return (
    <section className="workspace">
      <header>
        <nav className="views" aria-label="Vistas">
          <span aria-current="page">{board ? "Tablero" : "Mis tareas"}</span>{" "}
          <button
            aria-label={board ? "Volver a lista" : "Tablero"}
            className="switchView"
            disabled={busy}
            onClick={() => {
              show(null);
              setBoard(!board);
            }}
          >
            {board ? <List /> : <Columns3 />}
            <span>{board ? "Volver a lista" : "Tablero"}</span>
          </button>
        </nav>
        <div className="brand" role="img" aria-label="Cortassa Perfumerías" />
        <span className="accountName" role="status">
          {session.username}
        </span>
        <button
          disabled={saving}
          onClick={() => logout(false)}
          aria-label="Cerrar sesión"
        >
          <LogOut />
          <span>Cerrar sesión</span>
        </button>
      </header>
      {saveError && (
        <p role="alert">
          No se guardaron tus preferencias.{" "}
          <button onClick={retry}>Reintentar</button>
        </p>
      )}
      <div className="hero">
        <h1>{board ? "Tablero" : "Mis tareas"}</h1>
        {total !== undefined && (
          <label className="meter">
            {done} de {total} completadas
            <progress value={percent} max={100} />
          </label>
        )}
      </div>{" "}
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
          {counts.some((c) => c.isError) && (
            <p role="alert">No se pudieron actualizar los totales.</p>
          )}
        </>
      )}
      <div className="toolbar">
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

        <Controls
          value={filters}
          busy={busy}
          change={(next) => {
            notify("");
            update(next);
          }}
        />
      </div>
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
          report={report}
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
          <div className="taskHead" aria-hidden="true">
            <span>Tarea</span>
            <span>Creación</span>
            <span>Estado</span>
            <span>Prioridad</span>
            <span>Acciones</span>
          </div>
          <ul className="taskList" aria-busy={list.isFetching}>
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
