import { useLayoutEffect, useRef, useState } from "react";
import { usePreferences } from "@/hooks/useProfile";
import { type Action } from "@/lib/tasks-api";
import { create, change } from "@/Validation";
const headings = {
  create: "Nueva tarea",
  complete: "Completar tarea",
  delete: "Eliminar tarea",
  edit: "Editar tarea",
  comment: "Editar comentario",
  start: "Iniciar tarea",
};
export function TaskDialog({
  action,
  close,
  save,
  busy,
  error,
}: {
  action: Action;
  close: () => void;
  save: (input: unknown) => void;
  busy: boolean;
  error: string;
}) {
  const { priorities } = usePreferences();
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(
    action.kind === "edit"
      ? action.task.title
      : action.kind === "comment"
        ? (action.task.comment ?? "")
        : "",
  );
  const [invalid, setInvalid] = useState("");
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => {
      d.close();
      requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          document.querySelector<HTMLButtonElement>(".toolbar .solid")?.focus();
      });
    };
  }, []);
  const creating = action.kind === "create";
  const titleField = creating || action.kind === "edit";
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) return;
          const priority = new FormData(e.currentTarget).get("priority");
          if (
            action.kind === "edit" &&
            text.trim() === action.task.title &&
            priority === action.task.priority
          )
            return close();
          if (action.kind === "delete") return save(undefined);
          const result = creating
            ? create.safeParse({ title: text, priority })
            : change.safeParse(
                action.kind === "edit"
                  ? {
                      ...(text.trim() !== action.task.title
                        ? { title: text }
                        : {}),
                      ...(priority !== action.task.priority
                        ? { priority }
                        : {}),
                    }
                  : action.kind === "comment"
                    ? { comment: text }
                    : { status: "Completada", comment: text },
              );
          if (!result.success)
            return setInvalid(
              titleField
                ? "Ingresá entre 5 y 100 caracteres."
                : "El comentario admite hasta 100 caracteres.",
            );
          save(result.data);
        }}
      >
        <h2 id="dialog-title">{headings[action.kind]}</h2>
        {!creating && (
          <strong>
            #{action.task.id}
            {action.kind !== "edit" && " · " + action.task.title}
          </strong>
        )}
        {action.kind === "delete" && <p>Esta acción no se puede deshacer.</p>}
        {action.kind !== "delete" && (
          <>
            <label htmlFor="entry">
              {titleField ? "Título" : "Comentario opcional"}
            </label>
            <input
              id="entry"
              aria-invalid={!!invalid}
              aria-describedby={invalid ? "hint field-error" : "hint"}
              autoFocus
              value={text}
              disabled={busy}
              onChange={(e) => {
                setText(e.target.value);
                setInvalid("");
              }}
            />
            <small id="hint">
              {text.trim().length}/100 ·{" "}
              {titleField
                ? "Mínimo 5 caracteres."
                : action.kind === "comment"
                  ? "Dejalo vacío para quitar el comentario."
                  : "No se podrá reabrir la tarea."}
            </small>
          </>
        )}
        {titleField && (
          <>
            <label htmlFor="priority">Prioridad</label>
            <select
              id="priority"
              name="priority"
              disabled={busy}
              defaultValue={
                creating
                  ? priorities.includes("Media")
                    ? "Media"
                    : priorities[0]
                  : action.task.priority
              }
            >
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </>
        )}
        {(invalid || error) && (
          <p id="field-error" role="alert">
            {invalid || error}
          </p>
        )}
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            Cancelar
          </button>
          <button
            className={action.kind === "delete" ? "danger" : "solid"}
            disabled={busy}
          >
            {busy
              ? "Guardando…"
              : creating
                ? "Crear tarea"
                : action.kind === "delete"
                  ? "Eliminar"
                  : "Confirmar"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
