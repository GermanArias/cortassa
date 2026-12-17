import type { credentials } from "@/Validation";
import type { z } from "zod";
export type Session = { username: string; token: string };
export async function login(
  input: z.infer<typeof credentials>,
): Promise<Session> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(15000),
    redirect: "error",
    cache: "no-store",
  });
  if (response.status === 401)
    throw new Error("Usuario o contraseña incorrectos.");
  if (response.status === 400)
    throw new Error("Revisá los datos y reintentá en unos segundos.");
  if (!response.ok)
    throw new Error("No pudimos iniciar sesión. Reintentá en unos minutos.");
  const data = await response.json();
  if (typeof data?.token !== "string" || !data.token)
    throw new Error("Respuesta inesperada del servidor.");
  return { username: input.username, token: data.token };
}
