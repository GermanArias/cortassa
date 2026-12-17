import { z } from "zod";
import { ApiError } from "@/Contract";
import { authenticate } from "@/Services/auth";
import { identifier } from "@/Validation";
export type Context = { params: Promise<{ id: string }> };
export async function readId(ctx: Context) {
  return identifier.parse((await ctx.params).id);
}
export async function body<T>(req: Request, schema: z.ZodType<T>) {
  const invalid = new ApiError(
    400,
    "Se requiere JSON válido de hasta 4096 bytes",
  );
  if (
    !req.body ||
    req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
      "application/json"
  )
    throw invalid;
  const reader = req.body.getReader();
  const bytes = new Uint8Array(4096);
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > bytes.length) {
      await reader.cancel();
      throw invalid;
    }
    bytes.set(value, size);
    size += value.length;
  }
  let data;
  try {
    data = JSON.parse(
      new TextDecoder("utf8", { fatal: true }).decode(bytes.subarray(0, size)),
    );
  } catch {
    throw invalid;
  }
  return schema.parse(data);
}
export async function respond(action: () => Promise<unknown>, status = 200) {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  try {
    const result = await action();
    return status === 204
      ? new Response(null, { status, headers })
      : Response.json(result, { status, headers });
  } catch (error) {
    const failure =
      error instanceof ApiError
        ? error
        : error instanceof z.ZodError
          ? new ApiError(400, "Datos inválidos")
          : null;
    if (failure?.code === 401) headers.set("WWW-Authenticate", "Bearer");
    return Response.json(
      { error: failure?.message ?? "Error interno" },
      { status: failure?.code ?? 500, headers },
    );
  }
}
export function authorized(
  req: Request,
  action: (owner: string) => Promise<unknown>,
  status = 200,
) {
  return respond(async () => action(await authenticate(req)), status);
}
