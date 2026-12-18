import {
  ApiError,
  type Task,
  type TaskQuery,
  type Repository,
} from "@/Contract";
import { type Session, transaction } from "@/Database/connection";
import { normalize } from "@/Database/text";
import { catalogId } from "./catalogs";

const projection =
  "t.id,t.title,s.name AS status,p.name AS priority,t.comment,t.createdAt,t.updatedAt,t.completedAt";
const tables = ` FROM Tasks t JOIN TaskStatuses s ON s.id=t.statusId
JOIN TaskPriorities p ON p.id=t.priorityId `;

function serialize(row: Record<string, unknown>): Task {
  const { comment, ...task } = row;
  return { ...task, ...(comment ? { comment } : {}) } as Task;
}
async function owned(db: Session, owner: number, id: number) {
  const row = await db.get(
    "SELECT " +
      projection +
      tables +
      " WHERE t.userId=? AND t.id=? AND t.deletedAt IS NULL",
    owner,
    id,
  );
  if (row) return serialize(row);
  if (await db.get("SELECT 1 FROM Tasks WHERE id=? AND deletedAt IS NULL", id))
    throw new ApiError(403, "Acceso denegado");
  throw new ApiError(404, "Tarea inexistente");
}
function list(owner: number, query: TaskQuery) {
  const clauses = ["t.userId=?", "t.deletedAt IS NULL"];
  const params: (number | string)[] = [owner];
  if (query.status) {
    clauses.push(
      "t.statusId IN (SELECT id FROM TaskStatuses WHERE name IN (SELECT value FROM json_each(?)))",
    );
    params.push(JSON.stringify(query.status));
  }
  if (query.priority) {
    clauses.push(
      "t.priorityId IN (SELECT id FROM TaskPriorities WHERE name IN (SELECT value FROM json_each(?)))",
    );
    params.push(JSON.stringify(query.priority));
  }
  if (query.title) {
    clauses.push(
      "EXISTS (SELECT 1 FROM json_each(?) WHERE instr(t.normalizedTitle,value)>0)",
    );
    params.push(JSON.stringify(query.title.map(normalize)));
  }
  const where = " WHERE " + clauses.join(" AND ");
  const direction = query.order === "desc" ? " DESC" : " ASC";
  const order = (
    query.sortBy === "priority"
      ? ["p.displayOrder", "t.createdAt", "t.id"]
      : ["t.createdAt", "t.id"]
  )
    .map((field) => field + direction)
    .join(",");
  const { page, pageSize } = query;
  return transaction(async (db) => {
    const totalItems = Number(
      (await db.get(
        "SELECT count(*) AS total FROM Tasks t" + where,
        ...params,
      ))!.total,
    );
    const totalPages = Math.ceil(totalItems / pageSize);
    const items =
      page > totalPages
        ? []
        : (
            await db.all(
              "SELECT " +
                projection +
                tables +
                where +
                " ORDER BY " +
                order +
                " LIMIT ? OFFSET ?",
              ...params,
              pageSize,
              (page - 1) * pageSize,
            )
          ).map(serialize);
    return {
      items,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }, false);
}
export const repository: Repository = {
  list,
  create(owner, title, priority) {
    return transaction(async (db) => {
      const now = new Date().toISOString();
      const { lastInsertRowid } = await db.run(
        `INSERT INTO Tasks(userId,title,normalizedTitle,statusId,priorityId,createdAt,updatedAt)
VALUES (?,?,?,?,?,?,?)`,
        owner,
        title,
        normalize(title),
        await catalogId(db, "statuses", "Pendiente"),
        await catalogId(db, "priorities", priority),
        now,
        now,
      );
      return await owned(db, owner, Number(lastInsertRowid));
    });
  },
  update(owner, id, input, validateChange) {
    return transaction(async (db) => {
      const task = await owned(db, owner, id);
      validateChange(task, input);
      const now = new Date().toISOString();
      const next = input.status
        ? await catalogId(db, "statuses", input.status)
        : null;
      if (next !== null) {
        const allowed = await db.get(
          `SELECT 1 FROM TaskStatusTransitions tr
          JOIN Tasks t ON t.statusId=tr.fromStatusId
          WHERE t.id=? AND t.userId=? AND tr.toStatusId=?`,
          id,
          owner,
          next,
        );
        if (!allowed) throw new ApiError(400, "Transición inválida");
      }
      const priority = input.priority
        ? await catalogId(db, "priorities", input.priority)
        : null;
      const title = input.title ?? task.title;
      const comment =
        input.comment === undefined ? task.comment : input.comment;
      const completedAt =
        input.status === "Completada" ? now : task.completedAt;
      await db.run(
        `UPDATE Tasks
        SET title=?, normalizedTitle=?, comment=?, updatedAt=?, completedAt=?,
            statusId=COALESCE(?,statusId), priorityId=COALESCE(?,priorityId)
        WHERE id=? AND userId=? AND deletedAt IS NULL`,
        title,
        normalize(title),
        comment || null,
        now,
        completedAt,
        next,
        priority,
        id,
        owner,
      );
      return await owned(db, owner, id);
    });
  },
  remove(owner, id) {
    return transaction(async (db) => {
      await owned(db, owner, id);
      const now = new Date().toISOString();
      await db.run(
        "UPDATE Tasks SET deletedAt=?,updatedAt=? WHERE id=? AND userId=? AND deletedAt IS NULL",
        now,
        now,
        id,
        owner,
      );
    });
  },
};
