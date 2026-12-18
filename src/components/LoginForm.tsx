import "@/lib/zod-client";
import { Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent } from "react";
import { credentials } from "@/Validation";
import { login, type Session } from "@/lib/auth";

export default function LoginForm({
  onLogin,
}: {
  onLogin: (session: Session) => void;
}) {
  const [visible, show] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = credentials.safeParse({
      username: data.get("username"),
      password: data.get("password"),
    });
    if (!parsed.success) {
      setError("Revisá el usuario y la contraseña.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const session = await login(parsed.data);
      form.reset();
      onLogin(session);
    } catch (err) {
      setError(
        err instanceof Error && err.constructor === Error
          ? err.message
          : "No pudimos conectar. Revisá tu conexión e intentá de nuevo.",
      );
      setBusy(false);
    }
  }
  return (
    <form method="post" onSubmit={submit} aria-busy={busy}>
      <h1>Iniciar sesión</h1>
      <label htmlFor="user">Usuario</label>
      <input
        id="user"
        name="username"
        autoComplete="username"
        placeholder="Ingresá tu usuario"
        required
        maxLength={100}
        disabled={busy}
      />
      <label htmlFor="pass">Contraseña</label>
      <div className="password">
        <input
          id="pass"
          name="password"
          autoComplete="current-password"
          placeholder="Ingresá tu contraseña"
          type={visible ? "text" : "password"}
          required
          maxLength={256}
          disabled={busy}
        />
        <button
          type="button"
          onClick={() => show(!visible)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        >
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}
