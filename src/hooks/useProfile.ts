import { createContext, useContext, useEffect, useState, useRef } from "react";
import type { SettingsPatch } from "@/Contract";
import { preferencesApi, mergeSettings, type Profile } from "@/lib/preferences";
import { TaskError } from "@/lib/tasks-api";

export const Preferences = createContext<
  (Profile & { save: (patch: SettingsPatch) => void }) | null
>(null);
export function usePreferences() {
  const profile = useContext(Preferences);
  if (!profile) throw new Error("Faltan preferencias");
  return profile;
}
export function useProfile(token: string, expire: () => void) {
  const [profile, setProfile] = useState<Profile>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const [pending, setPending] = useState(false);
  const writer = useRef<() => void>(() => {});
  const queue = useRef<SettingsPatch[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const api = preferencesApi(token, controller.signal);
    function failure(reason: unknown) {
      if (controller.signal.aborted) return;
      if (reason instanceof TaskError && reason.status === 401) expire();
      else setError(true);
    }
    api.load().then((data) => {
      if (!controller.signal.aborted) setProfile(data);
    }, failure);
    let writing = false;
    // Solo hay un PATCH en vuelo. Una respuesta vieja nunca reemplaza cambios locales.
    writer.current = async () => {
      if (writing || controller.signal.aborted) return;
      writing = true;
      setPending(true);
      setError(false);
      try {
        while (queue.current.length) {
          const confirmed = await api.save(queue.current[0]);
          if (controller.signal.aborted) return;
          queue.current.shift();
          if (!queue.current.length)
            setProfile((prev) => prev && { ...prev, settings: confirmed });
        }
      } catch (reason) {
        failure(reason);
      } finally {
        writing = false;
        if (!controller.signal.aborted) setPending(false);
      }
    };
    return () => controller.abort();
  }, [token, attempt, expire]);
  function save(patch: SettingsPatch) {
    if (!Object.keys(patch).length) return;
    setProfile(
      (prev) =>
        prev && { ...prev, settings: mergeSettings(prev.settings, patch) },
    );
    queue.current.push(patch);
    if (!error) writer.current();
  }
  return {
    profile: profile && { ...profile, save },
    pending,
    error,
    retry: () => {
      if (profile) writer.current();
      else {
        setError(false);
        retry((n) => n + 1);
      }
    },
  };
}
