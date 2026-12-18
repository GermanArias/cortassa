import { transaction, type Session } from "@/Database/connection";
import { ApiError, type CatalogItem } from "@/Contract";
const catalogTable = {
  statuses: "TaskStatuses",
  priorities: "TaskPriorities",
} as const;
type Catalog = keyof typeof catalogTable;
export function catalog(kind: Catalog) {
  return transaction(
    async (db) =>
      (await db.all(
        "SELECT id,code,name,displayOrder FROM " +
          catalogTable[kind] +
          " WHERE isActive=1 ORDER BY displayOrder",
      )) as CatalogItem[],
    false,
  );
}
export async function catalogId(db: Session, kind: Catalog, name: string) {
  const item = await db.get(
    "SELECT id FROM " + catalogTable[kind] + " WHERE name=? AND isActive=1",
    name,
  );
  if (!item) throw new ApiError(400, "Valor de catálogo inválido o inactivo");
  return Number(item.id);
}
