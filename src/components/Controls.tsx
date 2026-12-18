import { useEffect, useState } from "react";
import { usePreferences } from "@/hooks/useProfile";
import { defaults, type Filters } from "@/lib/tasks-api";
function toggle<T>(items: T[], item: T) {
  return items.includes(item)
    ? items.filter((i) => i !== item)
    : [...items, item];
}
export function Controls({
  value,
  change,
  busy,
}: {
  value: Filters;
  change: (next: Filters) => void;
  busy: boolean;
}) {
  const { states, priorities } = usePreferences();
  const [text, setText] = useState(value.title);
  useEffect(() => {
    setText(value.title);
  }, [value.title]);
  useEffect(() => {
    if (busy || text.trim() === value.title) return;
    const timer = setTimeout(
      () => change({ ...value, title: text.trim() }),
      300,
    );
    return () => clearTimeout(timer);
  }, [text, value, busy, change]);
  return (
    <fieldset className="controls" disabled={busy}>
      <input
        type="search"
        aria-label="Buscar tareas"
        placeholder="Buscar tareas…"
        maxLength={100}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <select
        aria-label="Ordenar"
        value={value.sortBy + "-" + value.order}
        onChange={(e) => {
          const [sortBy, order] = e.target.value.split("-") as [
            Filters["sortBy"],
            Filters["order"],
          ];
          change({ ...value, sortBy, order });
        }}
      >
        <option value="createdAt-desc">Más recientes</option>
        <option value="createdAt-asc">Más antiguas</option>
        <option value="priority-desc">Prioridad alta primero</option>
        <option value="priority-asc">Prioridad baja primero</option>
      </select>
      <details>
        <summary>
          Filtros ({value.statuses.length + value.priorities.length})
        </summary>
        <div>
          <b>Estado</b>
          {states.map((s) => (
            <label key={s}>
              <input
                type="checkbox"
                checked={value.statuses.includes(s)}
                onChange={() =>
                  change({ ...value, statuses: toggle(value.statuses, s) })
                }
              />
              {s}
            </label>
          ))}
          <b>Prioridad</b>
          {priorities.map((p) => (
            <label key={p}>
              <input
                type="checkbox"
                checked={value.priorities.includes(p)}
                onChange={() =>
                  change({ ...value, priorities: toggle(value.priorities, p) })
                }
              />
              {p}
            </label>
          ))}
        </div>
      </details>
      {(!!text ||
        !!value.statuses.length ||
        !!value.priorities.length ||
        value.sortBy !== defaults.sortBy ||
        value.order !== defaults.order) && (
        <button
          onClick={() => {
            setText("");
            change(defaults);
          }}
        >
          Limpiar filtros
        </button>
      )}
    </fieldset>
  );
}
