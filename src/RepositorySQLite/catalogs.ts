import { database } from "@/Database/connection";
import { ApiError, type CatalogItem } from "@/Contract";
const catalogTable = {
  statuses: "TaskStatuses",
  priorities: "TaskPriorities",
} as const;
type Catalog = keyof typeof catalogTable;
export function catalog(kind: Catalog) {
  return database()
    .prepare(
      "SELECT id,code,name,displayOrder FROM " +
        catalogTable[kind] +
        " WHERE isActive=1 ORDER BY displayOrder",
    )
    .all() as CatalogItem[];
}
export function catalogId(kind: Catalog, name: string) {
  const item = database()
    .prepare(
      "SELECT id FROM " + catalogTable[kind] + " WHERE name=? AND isActive=1",
    )
    .get(name);
  if (!item) throw new ApiError(400, "Valor de catálogo inválido o inactivo");
  return Number(item.id);
}
