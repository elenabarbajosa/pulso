// Abstracción de almacenamiento. Hoy: Redis (Upstash) y memoria (solo desarrollo).
// Mañana: se puede añadir un adaptador Postgres implementando esta misma interfaz.

export interface Versioned<T> {
  rev: number;
  data: T;
}

export interface StorageAdapter {
  readonly kind: "redis" | "memory";

  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { ttlSeconds?: number }): Promise<void>;
  del(...keys: string[]): Promise<void>;

  /** SET NX con TTL. Devuelve true si se adquirió. */
  setNX(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  /** INCR atómico; fija el TTL en la primera escritura. */
  incr(key: string, ttlSeconds: number): Promise<number>;

  hget<T>(key: string, field: string): Promise<T | null>;
  hset(key: string, field: string, value: unknown): Promise<void>;
  hmset(key: string, entries: Record<string, unknown>): Promise<void>;
  hgetall<T>(key: string): Promise<Record<string, T>>;
  hdel(key: string, ...fields: string[]): Promise<void>;

  sadd(key: string, ...members: string[]): Promise<void>;
  sismember(key: string, member: string): Promise<boolean>;
  srem(key: string, ...members: string[]): Promise<void>;
  smembers(key: string): Promise<string[]>;

  /** Documento con control de versión (compare-and-set) para evitar pisar cambios de otro dispositivo. */
  getDoc<T>(key: string): Promise<Versioned<T> | null>;
  casDoc<T>(key: string, expectedRev: number, data: T): Promise<{ ok: true; rev: number } | { ok: false; rev: number }>;
}
