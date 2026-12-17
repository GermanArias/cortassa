import { z } from "zod";
import { states, priorities } from "@/Contract";
const text = z.string().trim().max(100);
const title = text.min(5);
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
