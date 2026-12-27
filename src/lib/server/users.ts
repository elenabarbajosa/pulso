import "server-only";
import { randomUUID } from "node:crypto";
import { getStorage, K, userKeys } from "./storage";
import type { ConnectionStatus } from "../types";

export interface Profile {
  id: string;
  provider: string;
  sub: string;
  email: string | null;
  name: string;
  createdAt: string;
}

/** Resuelve (o crea) el ID interno del usuario. El ID interno es lo único que usa el resto de la app. */
export async function getOrCreateUser(p: { provider: string; sub: string; email: string | null; name: string }): Promise<string> {
  const s = getStorage();
  const idx = K.idxProvider(p.provider, p.sub);
  const existing = await s.get<string>(idx);
  if (existing) return existing;
  const id = randomUUID();
  // setNX evita duplicados si dos inicios de sesión simultáneos llegan a la vez
  const won = await s.setNX(idx, id, 60 * 60 * 24 * 365 * 50);
  if (!won) {
    const other = await s.get<string>(idx);
    if (other) return other;
  } else {
    // setNX guarda con TTL: lo reescribimos persistente (sin caducidad)
    await s.set(idx, id);
  }
  const profile: Profile = { id, provider: p.provider, sub: p.sub, email: p.email, name: p.name, createdAt: new Date().toISOString() };
  await s.set(K.profile(id), profile);
  await s.sadd(K.users, id);
  return id;
}

export const getProfile = (uid: string) => getStorage().get<Profile>(K.profile(uid));

export async function getSyncMeta(uid: string): Promise<SyncMeta> {
  return (await getStorage().get<SyncMeta>(K.sync(uid))) ?? emptySync();
}

export interface SyncMeta extends ConnectionStatus {
  whoopUserId: string | null;
  connectedAt: string | null;
}

export const emptySync = (): SyncMeta => ({
  provider: "whoop",
  state: "disconnected",
  lastSyncAt: null,
  lastSyncOk: null,
  lastError: null,
  backfillOldest: null,
  backfillDone: false,
  scopes: [],
  whoopUserId: null,
  connectedAt: null,
});

export const toPublicStatus = (m: SyncMeta): ConnectionStatus => {
  const { whoopUserId: _w, connectedAt: _c, ...pub } = m;
  void _w;
  void _c;
  return pub;
};

/** Exportación completa de los datos del usuario (sin tokens). */
export async function exportUser(uid: string) {
  const s = getStorage();
  const [profile, prefs, views, goals, journal, days, sync] = await Promise.all([
    s.get<Profile>(K.profile(uid)),
    s.get(K.state(uid, "prefs")),
    s.get(K.state(uid, "views")),
    s.get(K.state(uid, "goals")),
    s.hgetall(K.journal(uid)),
    s.hgetall(K.days(uid)),
    s.get<SyncMeta>(K.sync(uid)),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    profile: profile ? { id: profile.id, name: profile.name, email: profile.email, createdAt: profile.createdAt } : null,
    preferences: prefs,
    views,
    goals,
    journal: Object.values(journal),
    days: Object.values(days),
    connection: sync ? { state: sync.state, lastSyncAt: sync.lastSyncAt } : null,
    note: "Los tokens de WHOOP no se incluyen en la exportación.",
  };
}

/** Borra todos los datos del usuario y sus índices. */
export async function deleteUserData(uid: string) {
  const s = getStorage();
  const [profile, sync] = await Promise.all([s.get<Profile>(K.profile(uid)), s.get<SyncMeta>(K.sync(uid))]);
  const keys = userKeys(uid);
  if (profile) keys.push(K.idxProvider(profile.provider, profile.sub));
  if (sync?.whoopUserId) keys.push(K.idxWhoop(sync.whoopUserId));
  await s.del(...keys);
  await s.srem(K.users, uid);
}
