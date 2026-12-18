import type { Settings, SettingsPatch } from "@/Contract";
import { type Session, transaction } from "@/Database/connection";
import { catalogId } from "./catalogs";

async function read(db: Session, owner: number): Promise<Settings> {
  const values = (await db.get(
    "SELECT theme,defaultView,pageSize,sortBy,sortOrder FROM UserSettings WHERE userId=?",
    owner,
  )) as Omit<Settings, "columns" | "filters">;
  const rows = await db.all(
    `SELECT s.name,c.pageSize FROM UserColumnSettings c JOIN TaskStatuses s ON s.id=c.statusId WHERE c.userId=? AND s.isActive=1 ORDER BY s.displayOrder`,
    owner,
  );
  const columns = Object.fromEntries(
    rows.map((r) => [r.name, r.pageSize]),
  ) as Settings["columns"];
  const statuses = (
    await db.all(
      "SELECT s.name FROM UserStatusFilters f JOIN TaskStatuses s ON s.id=f.statusId WHERE f.userId=? AND s.isActive=1 ORDER BY s.displayOrder",
      owner,
    )
  ).map((r) => r.name) as Settings["filters"]["statuses"];
  const priorities = (
    await db.all(
      "SELECT p.name FROM UserPriorityFilters f JOIN TaskPriorities p ON p.id=f.priorityId WHERE f.userId=? AND p.isActive=1 ORDER BY p.displayOrder",
      owner,
    )
  ).map((r) => r.name) as Settings["filters"]["priorities"];
  return { ...values, columns, filters: { statuses, priorities } };
}
export function getSettings(owner: number) {
  return transaction(async (db) => await read(db, owner), false);
}
export function updateSettings(owner: number, patch: SettingsPatch) {
  return transaction(async (db) => {
    const now = new Date().toISOString();
    const { theme, defaultView, pageSize, sortBy, sortOrder } = {
      ...(await read(db, owner)),
      ...patch,
    };
    await db.run(
      "UPDATE UserSettings SET theme=?,defaultView=?,pageSize=?,sortBy=?,sortOrder=?,updatedAt=? WHERE userId=?",
      theme,
      defaultView,
      pageSize,
      sortBy,
      sortOrder,
      now,
      owner,
    );
    for (const [name, size] of Object.entries(patch.columns ?? {})) {
      await db.run(
        "UPDATE UserColumnSettings SET pageSize=?,updatedAt=? WHERE userId=? AND statusId=?",
        size!,
        now,
        owner,
        await catalogId(db, "statuses", name),
      );
    }
    if (patch.filters?.statuses) {
      await db.run("DELETE FROM UserStatusFilters WHERE userId=?", owner);
      for (const name of patch.filters.statuses)
        await db.run(
          "INSERT INTO UserStatusFilters(userId,statusId) VALUES(?,?)",
          owner,
          await catalogId(db, "statuses", name),
        );
    }
    if (patch.filters?.priorities) {
      await db.run("DELETE FROM UserPriorityFilters WHERE userId=?", owner);
      for (const name of patch.filters.priorities)
        await db.run(
          "INSERT INTO UserPriorityFilters(userId,priorityId) VALUES(?,?)",
          owner,
          await catalogId(db, "priorities", name),
        );
    }
    return await read(db, owner);
  });
}
