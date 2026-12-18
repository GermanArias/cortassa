import {
  states,
  priorities,
  type CatalogItem,
  type Settings,
  type SettingsPatch,
} from "@/Contract";
import { TaskError } from "./tasks-api";

function names<T extends string>(items: CatalogItem[], allowed: readonly T[]) {
  const values = items
    .map((item) => item.name)
    .filter((name): name is T => allowed.some((value) => value === name));
  if (!values.length || values.length !== items.length)
    throw new Error("Catálogo incompatible");
  return values;
}
export function preferencesApi(token: string, session: AbortSignal) {
  async function request<T>(path: string, patch?: SettingsPatch): Promise<T> {
    const res = await fetch("/api/" + path, {
      method: patch ? "PATCH" : "GET",
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + token,
        ...(patch ? { "Content-Type": "application/json" } : {}),
      },
      body: JSON.stringify(patch),
      signal: AbortSignal.any([session, AbortSignal.timeout(15000)]),
    });
    if (!res.ok) throw new TaskError(res.status);
    return res.json();
  }
  return {
    async load() {
      const [settings, statuses, levels] = await Promise.all([
        request<Settings>("settings"),
        request<CatalogItem[]>("catalogs/statuses"),
        request<CatalogItem[]>("catalogs/priorities"),
      ]);
      return {
        settings,
        states: names(statuses, states),
        priorities: names(levels, priorities),
      };
    },
    save: (patch: SettingsPatch) => request<Settings>("settings", patch),
  };
}
export type Profile = Awaited<
  ReturnType<ReturnType<typeof preferencesApi>["load"]>
>;
export function mergeSettings(
  settings: Settings,
  patch: SettingsPatch,
): Settings {
  return {
    ...settings,
    ...patch,
    filters: { ...settings.filters, ...patch.filters },
    columns: { ...settings.columns, ...patch.columns },
  };
}
