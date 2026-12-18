import { z } from "zod";
import { states, priorities } from "@/Contract";
const text = z
  .string()
  .trim()
  .max(100)
  .refine((value) => !value.includes("\u0000"));
const title = text.min(5).refine((value) => Array.from(value).length >= 5);
const priority = z.enum(priorities);
export const create = z.strictObject({
  title,
  priority: priority.default("Media"),
});
export const change = z.union([
  z.strictObject({ comment: text }),
  z.strictObject({ priority }),
  z.strictObject({ title, priority: priority.optional() }),
  z.strictObject({
    status: z.literal(states[1]),
    title: title.optional(),
    priority: priority.optional(),
  }),
  z.strictObject({
    status: z.literal(states[2]),
    title: title.optional(),
    priority: priority.optional(),
    comment: text.optional(),
  }),
]);
const positiveInteger = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.int().positive());
export const filters = z.strictObject({
  status: z.array(z.enum(states)).optional(),
  priority: z.array(priority).optional(),
  title: z.array(text.min(1)).optional(),
  page: positiveInteger.default(1),
  pageSize: positiveInteger.pipe(z.number().max(100)).default(10),
  sortBy: z.enum(["createdAt", "priority"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("asc"),
});
export function parseFilters(params: URLSearchParams) {
  const input: Record<string, string | string[]> = Object.create(null);
  for (const [key, value] of params) {
    const prev = input[key];
    if (Array.isArray(prev)) prev.push(value);
    else if (prev !== undefined) input[key] = [prev, value];
    else
      input[key] = ["title", "priority", "status"].includes(key)
        ? [value]
        : value;
  }
  return filters.parse(input);
}
export const identifier = positiveInteger;
export const credentials = z.strictObject({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(256),
});
const size = z.literal([5, 10, 20]);
const nonEmpty = (value: object) => Object.keys(value).length > 0;
const distinct = (values: string[]) => new Set(values).size === values.length;
export const settingsPatch = z
  .strictObject({
    theme: z.enum(["light", "dark"]).optional(),
    defaultView: z.enum(["list", "board"]).optional(),
    pageSize: size.optional(),
    sortBy: z.enum(["createdAt", "priority"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
    filters: z
      .strictObject({
        statuses: z.array(z.enum(states)).refine(distinct).optional(),
        priorities: z.array(priority).refine(distinct).optional(),
      })
      .refine(nonEmpty)
      .optional(),
    columns: z.partialRecord(z.enum(states), size).refine(nonEmpty).optional(),
  })
  .refine(nonEmpty);
