import type { Settings, SettingsPatch } from "@/Contract";
import { database, transaction } from "@/Database/connection";
import { catalogId } from "./catalogs";

function read(owner: number): Settings {
  const db = database();
  const values = db
    .prepare(
      "SELECT theme,defaultView,pageSize,sortBy,sortOrder FROM UserSettings WHERE userId=?",
    )
    .get(owner) as Omit<Settings, "columns" | "filters">;
  const rows = db
    .prepare(
      `SELECT s.name,c.pageSize FROM UserColumnSettings c JOIN TaskStatuses s ON s.id=c.statusId WHERE c.userId=? AND s.isActive=1 ORDER BY s.displayOrder`,
    )
    .all(owner);
  const columns = Object.fromEntries(
    rows.map((r) => [r.name, r.pageSize]),
  ) as Settings["columns"];
  const statuses = db
    .prepare(
      "SELECT s.name FROM UserStatusFilters f JOIN TaskStatuses s ON s.id=f.statusId WHERE f.userId=? AND s.isActive=1 ORDER BY s.displayOrder",
    )
    .all(owner)
    .map((r) => r.name) as Settings["filters"]["statuses"];
  const priorities = db
    .prepare(
      "SELECT p.name FROM UserPriorityFilters f JOIN TaskPriorities p ON p.id=f.priorityId WHERE f.userId=? AND p.isActive=1 ORDER BY p.displayOrder",
    )
    .all(owner)
    .map((r) => r.name) as Settings["filters"]["priorities"];
  return { ...values, columns, filters: { statuses, priorities } };
}
export function getSettings(owner: number) {
  return transaction(database(), () => read(owner), false);
}
export function updateSettings(owner: number, patch: SettingsPatch) {
  const db = database();
  return transaction(db, () => {
    const now = new Date().toISOString();
    const { theme, defaultView, pageSize, sortBy, sortOrder } = {
      ...read(owner),
      ...patch,
    };
    db.prepare(
      "UPDATE UserSettings SET theme=?,defaultView=?,pageSize=?,sortBy=?,sortOrder=?,updatedAt=? WHERE userId=?",
    ).run(theme, defaultView, pageSize, sortBy, sortOrder, now, owner);
    for (const [name, size] of Object.entries(patch.columns ?? {})) {
      db.prepare(
        "UPDATE UserColumnSettings SET pageSize=?,updatedAt=? WHERE userId=? AND statusId=?",
      ).run(size!, now, owner, catalogId("statuses", name));
    }
    if (patch.filters?.statuses) {
      db.prepare("DELETE FROM UserStatusFilters WHERE userId=?").run(owner);
      for (const name of patch.filters.statuses)
        db.prepare(
          "INSERT INTO UserStatusFilters(userId,statusId) VALUES(?,?)",
        ).run(owner, catalogId("statuses", name));
    }
    if (patch.filters?.priorities) {
      db.prepare("DELETE FROM UserPriorityFilters WHERE userId=?").run(owner);
      for (const name of patch.filters.priorities)
        db.prepare(
          "INSERT INTO UserPriorityFilters(userId,priorityId) VALUES(?,?)",
        ).run(owner, catalogId("priorities", name));
    }
    return read(owner);
  });
}
