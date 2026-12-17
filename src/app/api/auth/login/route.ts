import { body, respond } from "@/Endpoints/http";
import { credentials } from "@/Validation";
import { login } from "@/Services/auth";
/** Emite un JWT por una hora. Solo acepta usuario y contraseña en JSON.
 * Ejemplo: POST /api/auth/login {"username":"UsuarioPrueba1","password":"<clave>"}
 */
export function POST(req: Request) {
  return respond(async () => login(await body(req, credentials)));
}
