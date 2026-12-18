import {
  ApiError,
  type Task,
  type TaskQuery,
  type Repository,
} from "@/Contract";
import { database, transaction } from "@/Database/connection";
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
function owned(owner: number, id: number) {
  const db = database();
  const row = db
    .prepare(
      "SELECT " +
        projection +
        tables +
        " WHERE t.userId=? AND t.id=? AND t.deletedAt IS NULL",
    )
    .get(owner, id);
  if (row) return serialize(row);
  if (
    db.prepare("SELECT 1 FROM Tasks WHERE id=? AND deletedAt IS NULL").get(id)
  )
    throw new ApiError(403, "Acceso denegado");
  throw new ApiError(404, "Tarea inexistente");
}
function list(owner: number, query: TaskQuery) {
  const db = database();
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
  return transaction(
    db,
    () => {
      const totalItems = Number(
        db
          .prepare("SELECT count(*) AS total FROM Tasks t" + where)
          .get(...params)!.total,
      );
      const totalPages = Math.ceil(totalItems / pageSize);
      const items =
        page > totalPages
          ? []
          : db
              .prepare(
                "SELECT " +
                  projection +
                  tables +
                  where +
                  " ORDER BY " +
                  order +
                  " LIMIT ? OFFSET ?",
              )
              .all(...params, pageSize, (page - 1) * pageSize)
              .map(serialize);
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
    },
    false,
  );
}
export const repository: Repository = {
  list,
  create(owner, title, priority) {
    const db = database();
    return transaction(db, () => {
      const now = new Date().toISOString();
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO Tasks(userId,title,normalizedTitle,statusId,priorityId,createdAt,updatedAt)
VALUES (?,?,?,?,?,?,?)`,
        )
        .run(
          owner,
          title,
          normalize(title),
          catalogId("statuses", "Pendiente"),
          catalogId("priorities", priority),
          now,
          now,
        );
      return owned(owner, Number(lastInsertRowid));
    });
  },
  update(owner, id, input, validateChange) {
    const db = database();
    return transaction(db, () => {
      const task = owned(owner, id);
      validateChange(task, input);
      const now = new Date().toISOString();
      const next = input.status ? catalogId("statuses", input.status) : null;
      if (next !== null) {
        const allowed = db
          .prepare(
            `SELECT 1 FROM TaskStatusTransitions tr
          JOIN Tasks t ON t.statusId=tr.fromStatusId
          WHERE t.id=? AND t.userId=? AND tr.toStatusId=?`,
          )
          .get(id, owner, next);
        if (!allowed) throw new ApiError(400, "Transición inválida");
      }
      const priority = input.priority
        ? catalogId("priorities", input.priority)
        : null;
      const title = input.title ?? task.title;
      const comment =
        input.comment === undefined ? task.comment : input.comment;
      const completedAt =
        input.status === "Completada" ? now : task.completedAt;
      db.prepare(
        `UPDATE Tasks
        SET title=?, normalizedTitle=?, comment=?, updatedAt=?, completedAt=?,
            statusId=COALESCE(?,statusId), priorityId=COALESCE(?,priorityId)
        WHERE id=? AND userId=? AND deletedAt IS NULL`,
      ).run(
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
      return owned(owner, id);
    });
  },
  remove(owner, id) {
    const db = database();
    transaction(db, () => {
      owned(owner, id);
      const now = new Date().toISOString();
      db.prepare(
        "UPDATE Tasks SET deletedAt=?,updatedAt=? WHERE id=? AND userId=? AND deletedAt IS NULL",
      ).run(now, now, id, owner);
    });
  },
};
