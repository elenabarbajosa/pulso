"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ConnectionStatus, DayRecord, EnrichedDay, Goals, JournalEntry, Locale, Prefs, PublicUser, ViewDef } from "@/lib/types";
import { demoStore, remoteStore, type Bootstrap, type Doc, type DocKey, type DocMap, type Store } from "@/lib/client/store";
import { applyTemplateToViews, defaultGoals, defaultPrefs, defaultViews } from "@/lib/dashboard/defaults";
import { sanitizeItems } from "@/lib/dashboard/editor";
import { enrich } from "@/lib/analytics";
import { todayIn } from "@/lib/time";
import { makeT, type TFn } from "@/lib/i18n";
import { Check, AlertTriangle, Info } from "lucide-react";

export interface Caps {
  auth: boolean;
  redis: boolean;
  whoop: boolean;
  demo: boolean;
  invite: boolean;
}

type Tone = "ok" | "warn" | "info";
interface ToastMsg {
  id: number;
  text: string;
  tone: Tone;
}

export interface AppCtx {
  mode: "demo" | "real";
  user: PublicUser | null;
  caps: Caps;
  ready: boolean;
  error: string | null;
  t: TFn;
  locale: Locale;
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  views: ViewDef[];
  setViews: (v: ViewDef[]) => void;
  goals: Goals;
  setGoals: (g: Goals) => void;
  journal: JournalEntry[];
  saveJournal: (e: JournalEntry) => Promise<void>;
  removeJournal: (date: string) => Promise<void>;
  days: EnrichedDay[];
  rawDays: DayRecord[];
  today: string;
  connection: ConnectionStatus;
  whoopAvailable: boolean;
  syncing: boolean;
  syncNow: () => Promise<void>;
  disconnect: (purge: boolean) => Promise<void>;
  exportData: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  toast: (text: string, tone?: Tone) => void;
  reload: () => Promise<void>;
}

const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp fuera de AppProvider");
  return c;
};

const emptyConn: ConnectionStatus = { provider: "whoop", state: "disconnected", lastSyncAt: null, lastSyncOk: null, lastError: null, backfillOldest: null, backfillDone: false, scopes: [] };

function applyUi(p: Prefs) {
  const d = document.documentElement;
  const resolve = () => (p.theme === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : p.theme);
  d.dataset.tpl = p.template;
  d.dataset.theme = resolve();
  d.dataset.density = p.density;
  d.lang = p.locale;
  try {
    // Solo preferencias de apariencia (no sensibles) para evitar parpadeo al cargar
    localStorage.setItem("pulso-ui", JSON.stringify({ template: p.template, theme: p.theme, density: p.density, locale: p.locale }));
  } catch {
    /* nada */
  }
}

export function AppProvider({ mode, user, caps, children }: { mode: "demo" | "real"; user: PublicUser | null; caps: Caps; children: ReactNode }) {
  const store: Store = mode === "demo" ? demoStore : remoteStore;
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prefsDoc, setPrefsDoc] = useState<Doc<Prefs> | null>(null);
  const [viewsDoc, setViewsDoc] = useState<Doc<DocMap["views"]> | null>(null);
  const [goalsDoc, setGoalsDoc] = useState<Doc<Goals> | null>(null);
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [rawDays, setRawDays] = useState<DayRecord[]>([]);
  const [connection, setConnection] = useState<ConnectionStatus>(emptyConn);
  const [syncing, setSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const queues = useRef<Record<string, Promise<unknown>>>({});
  const revs = useRef<Record<DocKey, number>>({ prefs: 0, views: 0, goals: 0 });
  const tid = useRef(0);

  const toast = useCallback((text: string, tone: Tone = "ok") => {
    const id = ++tid.current;
    setToasts((x) => [...x, { id, text, tone }]);
    setTimeout(() => setToasts((x) => x.filter((m) => m.id !== id)), 4200);
  }, []);

  const hydrate = useCallback((b: Bootstrap) => {
    setBoot(b);
    setJournal(b.journal);
    setRawDays(b.days);
    setConnection(b.connection);
  }, []);

  // Persistencia serializada por clave, con control de versión
  const persist = useCallback(
    <K extends DocKey>(key: K, data: DocMap[K], set: (d: Doc<DocMap[K]>) => void) => {
      const run = async () => {
        try {
          const r = await store.saveDoc(key, revs.current[key], data);
          if (r.ok) revs.current[key] = r.rev;
          else if (r.current) {
            revs.current[key] = r.current.rev;
            set(r.current);
            toastRef.current("conflict", "warn");
          }
        } catch {
          toastRef.current("save-error", "warn");
        }
      };
      queues.current[key] = (queues.current[key] ?? Promise.resolve()).then(run);
    },
    [store],
  );
  const toastRef = useRef<(k: string, tone: Tone) => void>(() => {});

  // Carga inicial
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const b = await store.load();
        if (cancelled) return;
        hydrate(b);
        const p = b.prefs ?? { rev: 0, data: defaultPrefs({ displayName: user?.name ?? "" }) };
        revs.current.prefs = p.rev;
        setPrefsDoc(p);
        if (!b.prefs) persist("prefs", p.data, setPrefsDoc);
        const v = b.views ?? { rev: 0, data: { views: defaultViews(p.data.template) } };
        v.data = { views: v.data.views.map((x) => ({ ...x, desktop: sanitizeItems(x.desktop), mobile: x.mobile ? sanitizeItems(x.mobile) : null })) };
        revs.current.views = v.rev;
        setViewsDoc(v);
        if (!b.views) persist("views", v.data, setViewsDoc);
        const g = b.goals ?? { rev: 0, data: defaultGoals() };
        revs.current.goals = g.rev;
        setGoalsDoc(g);
        if (!b.goals) persist("goals", g.data, setGoalsDoc);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "error");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  const prefs = prefsDoc?.data ?? defaultPrefs();
  const locale = prefs.locale;
  const t = useMemo(() => makeT(locale), [locale]);
  toastRef.current = (k, tone) => toast(k === "conflict" ? t("toast.conflict") : t("toast.saveError"), tone);

  useEffect(() => {
    if (!prefsDoc) return;
    applyUi(prefs);
    if (prefs.theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const f = () => applyUi(prefs);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [prefsDoc, prefs]);

  const prefsRef = useRef<Doc<Prefs> | null>(null);
  const viewsRef = useRef<Doc<DocMap["views"]> | null>(null);
  prefsRef.current = prefsDoc;
  viewsRef.current = viewsDoc;

  const setPrefs = useCallback(
    (patch: Partial<Prefs>) => {
      const cur = prefsRef.current ?? { rev: 0, data: defaultPrefs() };
      const next: Prefs = { ...cur.data, ...patch };
      const doc = { rev: cur.rev, data: next };
      prefsRef.current = doc;
      setPrefsDoc(doc);
      persist("prefs", next, setPrefsDoc);
      if (patch.template && patch.template !== cur.data.template && viewsRef.current) {
        const vd = viewsRef.current;
        const nv = { views: applyTemplateToViews(vd.data.views, patch.template) };
        viewsRef.current = { rev: vd.rev, data: nv };
        setViewsDoc(viewsRef.current);
        persist("views", nv, setViewsDoc);
      }
    },
    [persist],
  );

  const setViews = useCallback(
    (views: ViewDef[]) => {
      const data = { views };
      setViewsDoc((cur) => ({ rev: cur?.rev ?? 0, data }));
      persist("views", data, setViewsDoc);
    },
    [persist],
  );

  const setGoals = useCallback(
    (g: Goals) => {
      setGoalsDoc((cur) => ({ rev: cur?.rev ?? 0, data: g }));
      persist("goals", g, setGoalsDoc);
    },
    [persist],
  );

  const saveJournal = useCallback(
    async (e: JournalEntry) => {
      setJournal((j) => [...j.filter((x) => x.date !== e.date), e].sort((a, b) => a.date.localeCompare(b.date)));
      try {
        await store.putJournal(e);
      } catch {
        toast(t("toast.saveError"), "warn");
      }
    },
    [store, toast, t],
  );
  const removeJournal = useCallback(
    async (date: string) => {
      setJournal((j) => j.filter((x) => x.date !== date));
      try {
        await store.delJournal(date);
      } catch {
        toast(t("toast.saveError"), "warn");
      }
    },
    [store, toast, t],
  );

  const reload = useCallback(async () => {
    const b = await store.load();
    hydrate(b);
  }, [store, hydrate]);

  const syncNow = useCallback(async () => {
    if (mode === "demo") {
      toast(t("toast.demoSync"), "info");
      return;
    }
    setSyncing(true);
    try {
      let r = await store.sync("incremental");
      if (!r.ok) {
        setConnection(r.connection);
        toast(r.error ? `${t("toast.syncError")}: ${r.error}` : t("toast.syncError"), "warn");
        return;
      }
      for (let i = 0; i < 12 && !r.backfillDone && r.ok; i++) {
        r = await store.sync("backfill");
        setConnection(r.connection);
      }
      await reload();
      toast(t("toast.synced"));
    } catch {
      toast(t("toast.syncError"), "warn");
    } finally {
      setSyncing(false);
    }
  }, [mode, store, toast, t, reload]);

  // Sincronización automática al abrir si hay conexión y los datos tienen más de 15 min
  const autoSynced = useRef(false);
  useEffect(() => {
    if (mode !== "real" || !boot || autoSynced.current || connection.state !== "connected") return;
    const age = connection.lastSyncAt ? Date.now() - Date.parse(connection.lastSyncAt) : Infinity;
    if (age > 15 * 60_000 || !connection.backfillDone) {
      autoSynced.current = true;
      void syncNow();
    }
  }, [mode, boot, connection, syncNow]);

  const disconnect = useCallback(
    async (purge: boolean) => {
      setConnection(await store.disconnect(purge));
      await reload();
      toast(t("toast.disconnected"));
    },
    [store, reload, toast, t],
  );

  const goals = goalsDoc?.data ?? defaultGoals();
  const views = viewsDoc?.data.views ?? [];
  const today = useMemo(() => todayIn(prefs.tz), [prefs.tz]);
  const days = useMemo(() => enrich(rawDays, journal), [rawDays, journal]);
  const ready = Boolean(boot && prefsDoc && viewsDoc && goalsDoc);

  const value: AppCtx = {
    mode, user, caps, ready, error, t, locale, prefs, setPrefs, views, setViews, goals, setGoals, journal, saveJournal, removeJournal,
    days, rawDays, today, connection, whoopAvailable: boot?.whoopAvailable ?? false, syncing, syncNow, disconnect,
    exportData: () => store.exportData(),
    deleteAccount: () => store.deleteAccount(),
    toast, reload,
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="no-print" aria-live="polite" style={{ position: "fixed", bottom: 16, right: 16, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8, zIndex: 80 }}>
        {toasts.map((m) => (
          <div key={m.id} className="card rise" role="status" style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 14px", boxShadow: "0 6px 24px rgba(0,0,0,.25)", border: "1px solid var(--border)" }}>
            {m.tone === "ok" ? <Check size={16} color="var(--ok)" /> : m.tone === "warn" ? <AlertTriangle size={16} color="var(--warn)" /> : <Info size={16} color="var(--accent)" />}
            <span style={{ fontSize: 14 }}>{m.text}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
