// Capa de datos del cliente. Dos implementaciones con la MISMA interfaz:
//  · remoteStore → API del servidor (usuarios reales, datos en Redis)
//  · demoStore   → localStorage con prefijo propio (solo datos FICTICIOS y preferencias de demo)
import type { ConnectionStatus, DayRecord, Goals, JournalEntry, Prefs, PublicUser, ViewDef } from "../types";
import { generateDemo } from "../demo/generator";
import { todayIn } from "../time";

export interface Doc<T> {
  rev: number;
  data: T;
}
export type DocKey = "prefs" | "views" | "goals";
export interface DocMap {
  prefs: Prefs;
  views: { views: ViewDef[] };
  goals: Goals;
}

export interface Bootstrap {
  user: PublicUser | null;
  prefs: Doc<Prefs> | null;
  views: Doc<DocMap["views"]> | null;
  goals: Doc<Goals> | null;
  journal: JournalEntry[];
  days: DayRecord[];
  connection: ConnectionStatus;
  whoopAvailable: boolean;
}

export type SaveResult<K extends DocKey> = { ok: true; rev: number } | { ok: false; current: Doc<DocMap[K]> | null };

export interface SyncOutcome {
  ok: boolean;
  connection: ConnectionStatus;
  backfillDone: boolean;
  error?: string;
}

export interface Store {
  kind: "demo" | "remote";
  load(): Promise<Bootstrap>;
  saveDoc<K extends DocKey>(key: K, rev: number, data: DocMap[K]): Promise<SaveResult<K>>;
  putJournal(e: JournalEntry): Promise<void>;
  delJournal(date: string): Promise<void>;
  sync(mode: "incremental" | "backfill"): Promise<SyncOutcome>;
  disconnect(purge: boolean): Promise<ConnectionStatus>;
  exportData(): Promise<void>;
  deleteAccount(): Promise<void>;
  /** Borra los datos locales de demo (reinicio) */
  reset?(): void;
}

const disconnected: ConnectionStatus = { provider: "whoop", state: "disconnected", lastSyncAt: null, lastSyncOk: null, lastError: null, backfillOldest: null, backfillDone: false, scopes: [] };

async function api<T>(path: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) }, credentials: "same-origin" });
  let body = null as T;
  try {
    body = (await res.json()) as T;
  } catch {
    /* sin cuerpo */
  }
  return { status: res.status, body };
}

function download(filename: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const remoteStore: Store = {
  kind: "remote",
  async load() {
    const r = await api<Bootstrap & { error?: string }>("/api/bootstrap");
    if (r.status === 401) {
      window.location.href = "/login";
      throw new Error("unauthorized");
    }
    if (r.status !== 200) throw new Error(r.body?.error ?? "No se pudo cargar");
    return r.body;
  },
  async saveDoc(key, rev, data) {
    const r = await api<{ rev?: number; current?: Doc<DocMap[typeof key]> | null }>(`/api/state/${key}`, { method: "PUT", body: JSON.stringify({ rev, data }) });
    if (r.status === 200 && r.body.rev != null) return { ok: true, rev: r.body.rev };
    if (r.status === 409) return { ok: false, current: r.body.current ?? null };
    throw new Error("No se pudo guardar");
  },
  async putJournal(e) {
    const r = await api("/api/journal", { method: "PUT", body: JSON.stringify(e) });
    if (r.status !== 200) throw new Error("No se pudo guardar el diario");
  },
  async delJournal(date) {
    const r = await api(`/api/journal?date=${encodeURIComponent(date)}`, { method: "DELETE" });
    if (r.status !== 200) throw new Error("No se pudo borrar");
  },
  async sync(mode) {
    const r = await api<{ result?: { ok: boolean; backfillDone: boolean; error?: string }; connection?: ConnectionStatus; error?: string }>("/api/whoop/sync", { method: "POST", body: JSON.stringify({ mode }) });
    const conn = r.body?.connection ?? disconnected;
    return { ok: r.status === 200 && !!r.body?.result?.ok, connection: conn, backfillDone: !!r.body?.result?.backfillDone, error: r.body?.result?.error ?? r.body?.error };
  },
  async disconnect(purge) {
    const r = await api<{ connection: ConnectionStatus }>("/api/whoop/disconnect", { method: "POST", body: JSON.stringify({ purge }) });
    if (r.status !== 200) throw new Error("No se pudo desconectar");
    return r.body.connection;
  },
  async exportData() {
    const res = await fetch("/api/account");
    if (!res.ok) throw new Error("No se pudo exportar");
    download("pulso-export.json", await res.text(), "application/json");
  },
  async deleteAccount() {
    const r = await api("/api/account", { method: "DELETE", body: JSON.stringify({ confirm: "ELIMINAR" }) });
    if (r.status !== 200) throw new Error("No se pudo eliminar la cuenta");
  },
};

// ───────── Demo ─────────
const NS = "pulso-demo:";
const ls = {
  get<T>(k: string): T | null {
    try {
      const v = localStorage.getItem(NS + k);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem(NS + k, JSON.stringify(v));
    } catch {
      /* cuota o modo privado: el demo sigue funcionando en memoria de la sesión */
    }
  },
};

export const demoStore: Store = {
  kind: "demo",
  async load() {
    const prefs = ls.get<Doc<Prefs>>("prefs");
    const tz = prefs?.data.tz ?? "Europe/Madrid";
    const today = todayIn(tz);
    const gen = generateDemo(today);
    let journal = ls.get<JournalEntry[]>("journal");
    if (!journal) {
      journal = gen.journal;
      ls.set("journal", journal);
    }
    return {
      user: null,
      prefs,
      views: ls.get("views"),
      goals: ls.get("goals"),
      journal,
      days: gen.days,
      connection: { ...disconnected, state: "connected", lastSyncAt: new Date().toISOString(), lastSyncOk: true, backfillDone: true },
      whoopAvailable: false,
    };
  },
  async saveDoc(key, rev, data) {
    const cur = ls.get<Doc<unknown>>(key);
    if ((cur?.rev ?? 0) !== rev) return { ok: false, current: cur as never };
    ls.set(key, { rev: rev + 1, data });
    return { ok: true, rev: rev + 1 };
  },
  async putJournal(e) {
    const j = (ls.get<JournalEntry[]>("journal") ?? []).filter((x) => x.date !== e.date);
    j.push(e);
    j.sort((a, b) => a.date.localeCompare(b.date));
    ls.set("journal", j);
  },
  async delJournal(date) {
    ls.set("journal", (ls.get<JournalEntry[]>("journal") ?? []).filter((x) => x.date !== date));
  },
  async sync() {
    return { ok: true, connection: { ...disconnected, state: "connected", lastSyncAt: new Date().toISOString(), lastSyncOk: true, backfillDone: true }, backfillDone: true };
  },
  async disconnect() {
    return disconnected;
  },
  async exportData() {
    const gen = generateDemo(todayIn(ls.get<Doc<Prefs>>("prefs")?.data.tz ?? "Europe/Madrid"));
    download("pulso-demo-export.json", JSON.stringify({ note: "Datos FICTICIOS de demostración", days: gen.days, journal: ls.get("journal"), views: ls.get("views"), prefs: ls.get("prefs") }, null, 2), "application/json");
  },
  async deleteAccount() {
    demoStore.reset?.();
  },
  reset() {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(NS)).forEach((k) => localStorage.removeItem(k));
    } catch {
      /* nada */
    }
  },
};
