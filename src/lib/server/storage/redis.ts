import { Redis } from "@upstash/redis";
import type { StorageAdapter, Versioned } from "./adapter";
import { decodeStored } from "./codec";

// Todo se serializa a JSON a mano (automaticDeserialization desactivado) para tener un comportamiento
// idéntico al adaptador en memoria y poder usar scripts Lua sin sorpresas.
const CAS_SCRIPT = `
local rev = tonumber(redis.call('GET', KEYS[2]) or '0')
if rev ~= tonumber(ARGV[1]) then return {0, rev} end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SET', KEYS[2], rev + 1)
return {1, rev + 1}
`;

const INCR_SCRIPT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n
`;

export class RedisAdapter implements StorageAdapter {
  readonly kind = "redis" as const;
  private r: Redis;

  constructor(url: string, token: string) {
    this.r = new Redis({ url, token, automaticDeserialization: false });
  }

  async get<T>(key: string) {
    return decodeStored<T>(await this.r.get<string>(key), `key=${key}`);
  }
  async set(key: string, value: unknown, opts?: { ttlSeconds?: number }) {
    const s = JSON.stringify(value);
    if (opts?.ttlSeconds) await this.r.set(key, s, { ex: opts.ttlSeconds });
    else await this.r.set(key, s);
  }
  async del(...keys: string[]) {
    if (keys.length) await this.r.del(...keys);
  }
  async setNX(key: string, value: string, ttl: number) {
    const res = await this.r.set(key, JSON.stringify(value), { nx: true, ex: ttl });
    return res === "OK";
  }
  async incr(key: string, ttl: number) {
    return Number(await this.r.eval(INCR_SCRIPT, [key], [String(ttl)]));
  }
  async hget<T>(key: string, field: string) {
    return decodeStored<T>(await this.r.hget<string>(key, field), `hash=${key} field=${field}`);
  }
  async hset(key: string, field: string, value: unknown) {
    await this.r.hset(key, { [field]: JSON.stringify(value) });
  }
  async hmset(key: string, entries: Record<string, unknown>) {
    const flat: Record<string, string> = {};
    for (const [f, v] of Object.entries(entries)) flat[f] = JSON.stringify(v);
    if (Object.keys(flat).length) await this.r.hset(key, flat);
  }
  async hgetall<T>(key: string) {
    const raw = (await this.r.hgetall<Record<string, string>>(key)) ?? {};
    const out: Record<string, T> = {};
    for (const [f, v] of Object.entries(raw)) {
      const parsed = decodeStored<T>(v, `hash=${key} field=${f}`);
      if (parsed != null) out[f] = parsed;
    }
    return out;
  }
  async hdel(key: string, ...fields: string[]) {
    if (fields.length) await this.r.hdel(key, ...fields);
  }
  async sadd(key: string, ...members: string[]) {
    if (members.length) await this.r.sadd(key, members[0], ...members.slice(1));
  }
  async sismember(key: string, member: string) {
    return (await this.r.sismember(key, member)) === 1;
  }
  async srem(key: string, ...members: string[]) {
    if (members.length) await this.r.srem(key, ...members);
  }
  async smembers(key: string) {
    return ((await this.r.smembers(key)) as string[]) ?? [];
  }
  async getDoc<T>(key: string): Promise<Versioned<T> | null> {
    const [data, rev] = await Promise.all([this.get<T>(key), this.r.get<string>(`${key}:rev`)]);
    return data == null ? null : { rev: Number(rev ?? 0), data };
  }
  async casDoc<T>(key: string, expectedRev: number, data: T) {
    const res = (await this.r.eval(CAS_SCRIPT, [key, `${key}:rev`], [String(expectedRev), JSON.stringify(data)])) as [number, number];
    return res[0] === 1 ? { ok: true as const, rev: Number(res[1]) } : { ok: false as const, rev: Number(res[1]) };
  }
}
