"use client";
import type { TaskPage } from "@/Contract";
type Props = {
  label: string;
  pagination: TaskPage["pagination"];
  busy: boolean;
  onChange: (page: number, size: number) => void;
};
export function Pagination({ label, pagination, busy, onChange }: Props) {
  const {
    page,
    pageSize,
    totalItems,
    totalPages,
    hasNextPage,
    hasPreviousPage,
  } = pagination;
  if (!totalItems) return null;
  const first = Math.max(1, Math.min(page - 1, totalPages - 2));
  return (
    <nav className="pager" aria-label={label} aria-busy={busy}>
      <span aria-live="polite">
        {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, totalItems)} de{" "}
        {totalItems}
      </span>
      {totalPages > 1 && (
        <div>
          <button
            type="button"
            aria-label="Página anterior"
            disabled={busy || !hasPreviousPage}
            onClick={() => onChange(page - 1, pageSize)}
          >
            ‹
          </button>
          {Array.from(
            { length: Math.min(3, totalPages) },
            (_, i) => first + i,
          ).map((n) => (
            <button
              type="button"
              key={n}
              className="number"
              aria-label={"Página " + n}
              aria-current={n === page ? "page" : undefined}
              disabled={busy}
              onClick={() => {
                if (page !== n) onChange(n, pageSize);
              }}
            >
              {n}
            </button>
          ))}
          <span className="compact">
            {page} de {totalPages}
          </span>
          <button
            type="button"
            aria-label="Página siguiente"
            disabled={busy || !hasNextPage}
            onClick={() => onChange(page + 1, pageSize)}
          >
            ›
          </button>
        </div>
      )}
      <label>
        Mostrar{" "}
        <select
          value={pageSize}
          disabled={busy}
          onChange={(e) => onChange(1, Number(e.target.value))}
        >
          {[5, 10, 20].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
    </nav>
  );
}
