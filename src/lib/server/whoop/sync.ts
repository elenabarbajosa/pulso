import "server-only";
import type { DayRecord } from "@/lib/types";
import { addDays, diffDays, todayIn } from "@/lib/time";
import { normalize, type WCycle, type WRecovery, type WSleep, type WWorkout } from "@/lib/whoop-normalize";
import { getStorage, K } from "../storage";
import { getSyncMeta, type SyncMeta } from "../users";
import { WhoopClient } from "./client";
import { getAccessToken, NeedsReconnect } from "./tokens";

export const BACKFILL_DAYS = 400;
const WINDOW_DAYS = 45;

export interface SyncResult {
  ok: boolean;
  written: number;
  requests: number;
  backfillDone: boolean;
  backfillOldest: string | null;
  error?: string;
}

export async function fetchWindow(client: WhoopClient, from: string, to: string): Promise<DayRecord[]> {
  // Margen de ±2 días para capturar ciclos/sueños que cruzan el borde; normalize() recorta al rango pedido
  const start = `${addDays(from, -2)}T00:00:00.000Z`;
  const end = `${addDays(to, 2)}T00:00:00.000Z`;
  const cycles = await client.collect<WCycle>("/v2/cycle", start, end);
  const sleeps = await client.collect<WSleep>("/v2/activity/sleep", start, end);
  const recoveries = await client.collect<WRecovery>("/v2/recovery", start, end);
  const workouts = await client.collect<WWorkout>("/v2/activity/workout", start, end);
  return normalize({ cycles, sleeps, recoveries, workouts }, { from, to });
}

async function writeDays(uid: string, from: string, to: string, days: DayRecord[]) {
  const s = getStorage();
  const have = new Map(days.map((d) => [d.date, d]));
  // Se escriben todas las fechas de la ventana: las que no devolvió WHOOP quedan vacías (sin dato), no inventadas
  const entries: Record<string, DayRecord> = {};
  for (let i = 0; i <= diffDays(from, to); i++) {
    const date = addDays(from, i);
    const d = have.get(date);
    if (d) entries[date] = d;
  }
  await s.hmset(K.days(uid), entries);
  return Object.keys(entries).length;
}

/**
 * Sincroniza un usuario. `mode: "incremental"` actualiza los últimos días; `"backfill"` descarga histórico hacia atrás
 * en ventanas de 45 días hasta agotar `budgetMs` (la llamada puede repetirse hasta `backfillDone`).
 */
export async function syncUser(
  uid: string,
  opts: { mode: "incremental" | "backfill"; tz: string; budgetMs?: number; client?: WhoopClient; now?: Date },
): Promise<SyncResult> {
  const s = getStorage();
  const meta: SyncMeta = await getSyncMeta(uid);
  if (meta.state === "disconnected") return { ok: false, written: 0, requests: 0, backfillDone: false, backfillOldest: null, error: "No conectado" };

  const now = opts.now ?? new Date();
  const today = todayIn(opts.tz, now);
  const deadline = Date.now() + (opts.budgetMs ?? 40_000);
  const client = opts.client ?? new WhoopClient({ getToken: (force) => getAccessToken(uid, { force }) });
  let written = 0;

  try {
    if (opts.mode === "incremental") {
      written += await writeDays(uid, addDays(today, -7), today, await fetchWindow(client, addDays(today, -7), today));
    } else {
      let oldest = meta.backfillOldest ?? addDays(today, 1);
      const limit = addDays(today, -BACKFILL_DAYS);
      while (oldest > limit && Date.now() < deadline) {
        const to = addDays(oldest, -1);
        const from = addDays(to, -(WINDOW_DAYS - 1));
        written += await writeDays(uid, from, to, await fetchWindow(client, from, to));
        oldest = from;
        await s.set(K.sync(uid), { ...(await getSyncMeta(uid)), backfillOldest: oldest });
      }
      meta.backfillOldest = oldest;
      meta.backfillDone = oldest <= limit;
    }
    const cur = await getSyncMeta(uid);
    const next: SyncMeta = {
      ...cur,
      state: "connected",
      lastSyncAt: now.toISOString(),
      lastSyncOk: true,
      lastError: null,
      backfillOldest: opts.mode === "backfill" ? meta.backfillOldest : cur.backfillOldest,
      backfillDone: opts.mode === "backfill" ? meta.backfillDone : cur.backfillDone,
    };
    await s.set(K.sync(uid), next);
    return { ok: true, written, requests: client.requests, backfillDone: next.backfillDone, backfillOldest: next.backfillOldest };
  } catch (e) {
    const cur = await getSyncMeta(uid);
    const needs = e instanceof NeedsReconnect;
    const message = needs ? "Reconexión necesaria" : (e as Error).message.slice(0, 200);
    await s.set(K.sync(uid), { ...cur, state: needs ? "needs_reconnect" : cur.state, lastSyncOk: false, lastError: message });
    return { ok: false, written, requests: client.requests, backfillDone: cur.backfillDone, backfillOldest: cur.backfillOldest, error: message };
  }
}

const isDayRecord = (d: unknown): d is DayRecord =>
  d != null && typeof d === "object" && "date" in d && typeof (d as DayRecord).date === "string";

export async function readDays(uid: string, from: string, to: string): Promise<DayRecord[]> {
  const all = await getStorage().hgetall<DayRecord>(K.days(uid));
  return Object.values(all)
    .filter(isDayRecord)
    .filter((d) => d.date >= from && d.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));
}
