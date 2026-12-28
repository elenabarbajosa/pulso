import type { StorageAdapter, Versioned } from "./adapter";
import { decodeStored } from "./codec";

type Entry = { v: string; exp: number | null };

/** Solo desarrollo y tests: se pierde al reiniciar y no se comparte entre instancias. */
export class MemoryAdapter implements StorageAdapter {
  readonly kind = "memory" as const;
  private kv = new Map<string, Entry>();
  private hashes = new Map<string, Map<string, string>>();
  private sets = new Map<string, Set<string>>();
  private revs = new Map<string, number>();

  private live(key: string): Entry | undefined {
    const e = this.kv.get(key);
    if (!e) return undefined;
    if (e.exp && e.exp < Date.now()) {
      this.kv.delete(key);
      return undefined;
    }
    return e;
  }

  async get<T>(key: string) {
    const e = this.live(key);
    return e ? decodeStored<T>(e.v, `key=${key}`) : null;
  }
  async set(key: string, value: unknown, opts?: { ttlSeconds?: number }) {
    this.kv.set(key, { v: JSON.stringify(value), exp: opts?.ttlSeconds ? Date.now() + opts.ttlSeconds * 1000 : null });
  }
  async del(...keys: string[]) {
    for (const k of keys) {
      this.kv.delete(k);
      this.hashes.delete(k);
      this.sets.delete(k);
      this.revs.delete(k);
    }
  }
  async setNX(key: string, value: string, ttl: number) {
    if (this.live(key)) return false;
    this.kv.set(key, { v: JSON.stringify(value), exp: Date.now() + ttl * 1000 });
    return true;
  }
  async incr(key: string, ttl: number) {
    const e = this.live(key);
    const n = (e ? Number(decodeStored<number>(e.v, `key=${key}`) ?? 0) : 0) + 1;
    this.kv.set(key, { v: JSON.stringify(n), exp: e?.exp ?? Date.now() + ttl * 1000 });
    return n;
  }
  private h(key: string) {
    let m = this.hashes.get(key);
    if (!m) this.hashes.set(key, (m = new Map()));
    return m;
  }
  async hget<T>(key: string, field: string) {
    const v = this.hashes.get(key)?.get(field);
    return v === undefined ? null : decodeStored<T>(v, `hash=${key} field=${field}`);
  }
  async hset(key: string, field: string, value: unknown) {
    this.h(key).set(field, JSON.stringify(value));
  }
  async hmset(key: string, entries: Record<string, unknown>) {
    for (const [f, v] of Object.entries(entries)) this.h(key).set(f, JSON.stringify(v));
  }
  async hgetall<T>(key: string) {
    const out: Record<string, T> = {};
    for (const [f, v] of this.hashes.get(key) ?? []) {
      const parsed = decodeStored<T>(v, `hash=${key} field=${f}`);
      if (parsed != null) out[f] = parsed;
    }
    return out;
  }
  async hdel(key: string, ...fields: string[]) {
    for (const f of fields) this.hashes.get(key)?.delete(f);
  }
  async sadd(key: string, ...members: string[]) {
    let s = this.sets.get(key);
    if (!s) this.sets.set(key, (s = new Set()));
    members.forEach((m) => s!.add(m));
  }
  async sismember(key: string, member: string) {
    return this.sets.get(key)?.has(member) ?? false;
  }
  async srem(key: string, ...members: string[]) {
    members.forEach((m) => this.sets.get(key)?.delete(m));
  }
  async smembers(key: string) {
    return [...(this.sets.get(key) ?? [])];
  }
  async getDoc<T>(key: string): Promise<Versioned<T> | null> {
    const data = await this.get<T>(key);
    return data == null ? null : { rev: this.revs.get(key) ?? 0, data };
  }
  async casDoc<T>(key: string, expectedRev: number, data: T) {
    const rev = this.revs.get(key) ?? 0;
    if (rev !== expectedRev) return { ok: false as const, rev };
    this.revs.set(key, rev + 1);
    await this.set(key, data);
    return { ok: true as const, rev: rev + 1 };
  }
}
