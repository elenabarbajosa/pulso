import "server-only";
import type { StorageAdapter } from "./adapter";
import { MemoryAdapter } from "./memory";
import { RedisAdapter } from "./redis";
import { isProd, redisCreds } from "../env";

declare global {
  // eslint-disable-next-line no-var
  var __pulsoStorage: StorageAdapter | undefined;
}

export class StorageNotConfigured extends Error {
  constructor() {
    super("Almacenamiento no configurado: define UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN");
  }
}

/** Redis si está configurado; memoria solo en desarrollo. En producción sin Redis falla de forma explícita. */
export function getStorage(): StorageAdapter {
  if (globalThis.__pulsoStorage) return globalThis.__pulsoStorage;
  const c = redisCreds();
  if (c) return (globalThis.__pulsoStorage = new RedisAdapter(c.url, c.token));
  if (isProd()) throw new StorageNotConfigured();
  console.warn("[pulso] Sin Redis: usando memoria (solo desarrollo; los datos se pierden al reiniciar).");
  return (globalThis.__pulsoStorage = new MemoryAdapter());
}

/** Solo para tests. */
export function setStorageForTests(s: StorageAdapter | undefined) {
  globalThis.__pulsoStorage = s;
}

export * from "./adapter";
export * from "./keys";
