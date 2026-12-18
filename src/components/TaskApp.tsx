"use client";
import { useState, useCallback, type ReactNode } from "react";
import { Sun, Moon } from "lucide-react";
import LoginForm from "./LoginForm";
import type { Session } from "@/lib/auth";
import Workspace from "./Workspace";
import { Preferences, useProfile } from "@/hooks/useProfile";

function Theme({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  return (
    <button
      className="theme"
      aria-label="Modo oscuro"
      aria-pressed={dark}
      onClick={toggle}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
function Account({
  session,
  logout,
  children,
}: {
  session: Session;
  logout: (expired: boolean) => void;
  children: ReactNode;
}) {
  const expire = useCallback(() => logout(true), [logout]);
  const { profile, error, retry, pending } = useProfile(session.token, expire);
  return (
    <main data-theme={profile?.settings.theme ?? "light"}>
      {profile ? (
        <Preferences.Provider value={profile}>
          <Theme
            dark={profile.settings.theme === "dark"}
            toggle={() =>
              profile.save({
                theme: profile.settings.theme === "dark" ? "light" : "dark",
              })
            }
          />
          <Workspace
            session={session}
            logout={logout}
            saving={pending}
            saveError={error}
            retry={retry}
          />
        </Preferences.Provider>
      ) : (
        <section className="access">
          {error ? (
            <p role="alert">
              No pudimos cargar tus preferencias y catálogos.{" "}
              <button onClick={retry}>Reintentar</button>
            </p>
          ) : (
            <p aria-live="polite">Cargando preferencias…</p>
          )}
          <button onClick={() => logout(false)}>Cerrar sesión</button>
        </section>
      )}
      {children}
    </main>
  );
}
export default function TaskApp({ children }: { children: ReactNode }) {
  const [expired, setExpired] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [dark, setDark] = useState(false);
  const logout = useCallback((expired: boolean) => {
    setExpired(expired);
    setSession(null);
  }, []);
  return session ? (
    <Account session={session} logout={logout}>
      {children}
    </Account>
  ) : (
    <main data-theme={dark ? "dark" : "light"}>
      <Theme dark={dark} toggle={() => setDark(!dark)} />
      <section className="access login">
        <header>
          <div className="brand" role="img" aria-label="Cortassa Perfumerías" />
        </header>
        <div className="hero">
          <strong>Bienvenido</strong>
          <span>Gestión de tareas</span>
        </div>
        {expired && <p role="alert">Tu sesión venció. Volvé a ingresar.</p>}
        <LoginForm onLogin={setSession} />
      </section>
      {children}
    </main>
  );
}
