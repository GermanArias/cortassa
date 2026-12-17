"use client";
import { useEffect, useState } from "react";

import LoginForm from "./LoginForm";
import type { Session } from "@/lib/auth";
import Workspace from "./Workspace";
export default function TaskApp({ children }: { children: React.ReactNode }) {
  const [expired, setExpired] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    try {
      setDark(localStorage.getItem("cortassa.theme") === "dark");
    } catch {}
  }, []);
  function toggle() {
    setDark(!dark);
    try {
      localStorage.setItem("cortassa.theme", dark ? "light" : "dark");
    } catch {}
  }
  return (
    <main data-theme={dark ? "dark" : "light"}>
      <button
        className="theme"
        aria-label="Modo oscuro"
        aria-pressed={dark}
        onClick={toggle}
      >
        {dark ? "☀" : "☾"}
      </button>
      {session ? (
        <Workspace
          session={session}
          logout={(expired) => {
            setExpired(expired);
            setSession(null);
          }}
        />
      ) : (
        <section className="access">
          <div className="brand" role="img" aria-label="Cortassa Perfumerías" />
          {expired && <p role="alert">Tu sesión venció. Volvé a ingresar.</p>}
          <LoginForm
            onLogin={(s) => {
              setExpired(false);
              setSession(s);
            }}
          />
          <p>
            Los datos son temporales y pueden perderse al reiniciarse el
            servidor.
          </p>
        </section>
      )}
      {children}
    </main>
  );
}
