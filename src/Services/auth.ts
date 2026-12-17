import { scrypt, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { ApiError } from "@/Contract";
const users = ["UsuarioPrueba1", "UsuarioPrueba2"];
const issuer = "cortassa",
  audience = "tasks";
const denied = () =>
  new ApiError(401, "Credenciales inválidas o token vencido");
function key() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET inválido");
  return new TextEncoder().encode(secret);
}
let active = 0;
export async function login({
  username,
  password,
}: {
  username: string;
  password: string;
}) {
  const index = users.indexOf(username);
  const stored = process.env[index === 1 ? "USER_2_HASH" : "USER_1_HASH"];
  if (!stored || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored))
    throw new Error("Falta configurar usuarios");
  const [salt, hash] = stored.split(":");
  if (active >= 2) throw new ApiError(400, "Reintentá en unos segundos");
  active++;
  try {
    const derived = await new Promise<Buffer>((resolve, reject) =>
      scrypt(
        password,
        salt,
        64,
        { N: 131072, maxmem: 160 * 1024 ** 2 },
        (error, result) => (error ? reject(error) : resolve(result)),
      ),
    );
    if (!timingSafeEqual(derived, Buffer.from(hash, "hex")) || index < 0)
      throw denied();
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(username)
      .setIssuedAt()
      .setIssuer(issuer)
      .setAudience(audience)
      .setExpirationTime("1h")
      .sign(key());
    return { token };
  } finally {
    active--;
  }
}
export async function authenticate(req: Request) {
  const token = /^Bearer (\S+)$/i.exec(
    req.headers.get("authorization") ?? "",
  )?.[1];
  if (!token) throw denied();
  const secret = key();
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer,
      audience,
      algorithms: ["HS256"],
      requiredClaims: ["exp", "sub", "iat"],
    });
    if (payload.sub && users.includes(payload.sub)) return payload.sub;
  } catch {}
  throw denied();
}
