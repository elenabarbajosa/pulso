import { beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { MemoryAdapter } from "@/lib/server/storage/memory";
import { setStorageForTests, K } from "@/lib/server/storage";
import { open, seal } from "@/lib/server/crypto";
import { WhoopClient, WhoopApiError } from "@/lib/server/whoop/client";
import { verifyWhoopSignature } from "@/lib/server/whoop/webhook";
import { hmacBase64 } from "@/lib/server/crypto";
import { normalize } from "@/lib/whoop-normalize";
import { getAccessToken, loadTokens, NeedsReconnect, saveTokens } from "@/lib/server/whoop/tokens";
import { fetchWindow, syncUser, readDays } from "@/lib/server/whoop/sync";
import { deleteUserData, exportUser, getOrCreateUser, getSyncMeta, emptySync } from "@/lib/server/users";
import { rateLimit } from "@/lib/server/ratelimit";

const KEY = randomBytes(32).toString("base64");
process.env.TOKEN_ENCRYPTION_KEY = KEY;
process.env.WHOOP_CLIENT_ID = "test-client";
process.env.WHOOP_CLIENT_SECRET = "test-secret";

const json = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });

describe("cifrado de tokens", () => {
  it("round-trip y ligado al usuario (AAD)", () => {
    const s = seal("secreto", "whoop:u1");
    expect(JSON.stringify(s)).not.toContain("secreto");
    expect(open(s, "whoop:u1")).toBe("secreto");
    expect(() => open(s, "whoop:u2")).toThrow(); // no se puede reutilizar el blob de otro usuario
  });
  it("rechaza claves de tamaño incorrecto", () => {
    expect(() => seal("x", "a", "corta")).toThrow();
  });
  it("detecta manipulación", () => {
    const s = seal("hola", "a");
    const t = { ...s, ct: Buffer.from("zzzz").toString("base64") };
    expect(() => open(t, "a")).toThrow();
  });
});

describe("cliente WHOOP", () => {
  it("pagina con next_token hasta agotar", async () => {
    const calls: string[] = [];
    const f = vi.fn(async (url: URL | string) => {
      const u = new URL(url.toString());
      calls.push(u.searchParams.get("nextToken") ?? "-");
      expect(u.searchParams.get("limit")).toBe("25");
      const tok = u.searchParams.get("nextToken");
      return json(tok ? { records: [{ id: 3 }], next_token: null } : { records: [{ id: 1 }, { id: 2 }], next_token: "abc" });
    });
    const c = new WhoopClient({ getToken: async () => "t", fetchImpl: f as unknown as typeof fetch });
    const out = await c.collect("/v2/cycle", "a", "b");
    expect(out).toHaveLength(3);
    expect(calls).toEqual(["-", "abc"]);
  });
  it("reintenta en 429 respetando Retry-After", async () => {
    const sleeps: number[] = [];
    let n = 0;
    const f = vi.fn(async () => (n++ === 0 ? new Response("", { status: 429, headers: { "retry-after": "3" } }) : json({ ok: 1 })));
    const c = new WhoopClient({ getToken: async () => "t", fetchImpl: f as unknown as typeof fetch, sleep: async (ms) => void sleeps.push(ms) });
    await c.get("/x");
    expect(sleeps).toEqual([3000]);
  });
  it("en 401 pide un token nuevo una sola vez", async () => {
    const forced: (boolean | undefined)[] = [];
    let n = 0;
    const f = vi.fn(async () => (n++ === 0 ? new Response("", { status: 401 }) : json({ ok: 1 })));
    const c = new WhoopClient({ getToken: async (force) => (forced.push(force), "t"), fetchImpl: f as unknown as typeof fetch });
    await c.get("/x");
    expect(forced).toEqual([false, true]);
    const f2 = vi.fn(async () => new Response("", { status: 401 }));
    const c2 = new WhoopClient({ getToken: async () => "t", fetchImpl: f2 as unknown as typeof fetch });
    await expect(c2.get("/x")).rejects.toBeInstanceOf(WhoopApiError);
    expect(f2).toHaveBeenCalledTimes(2);
  });
  it("corta la paginación infinita", async () => {
    const f = vi.fn(async () => json({ records: [], next_token: "loop" }));
    const c = new WhoopClient({ getToken: async () => "t", fetchImpl: f as unknown as typeof fetch, maxPages: 3 });
    await expect(c.collect("/v2/cycle", "a", "b")).rejects.toThrow(/páginas/);
  });
});

describe("firma de webhooks", () => {
  const secret = "s3cr3t";
  const body = '{"user_id":1,"id":"x","type":"sleep.updated"}';
  const ts = String(Date.now());
  const sig = hmacBase64(secret, ts + body);
  it("acepta firma válida y rechaza manipulada, vieja o ausente", () => {
    expect(verifyWhoopSignature(body, sig, ts, secret)).toBe(true);
    expect(verifyWhoopSignature(body + " ", sig, ts, secret)).toBe(false);
    expect(verifyWhoopSignature(body, sig, String(Date.now() - 3_600_000), secret)).toBe(false);
    expect(verifyWhoopSignature(body, null, ts, secret)).toBe(false);
    expect(verifyWhoopSignature(body, sig, ts, undefined)).toBe(false);
  });
});

describe("normalización v2", () => {
  const sleep = (id: string, end: string, extra = {}) => ({
    id, start: "2026-12-26T22:30:00.000Z", end, timezone_offset: "+01:00", nap: false, score_state: "SCORED",
    score: { stage_summary: { total_light_sleep_time_milli: 3 * 3.6e6, total_slow_wave_sleep_time_milli: 1.2 * 3.6e6, total_rem_sleep_time_milli: 1.8 * 3.6e6, total_awake_time_milli: 0.5 * 3.6e6 }, respiratory_rate: 14.5, sleep_performance_percentage: 90, sleep_efficiency_percentage: 92, sleep_consistency_percentage: 80 },
    ...extra,
  });
  const range = { from: "2026-12-20", to: "2026-12-31" };
  it("une sueño, recuperación, ciclo y entreno por día", () => {
    const [d] = normalize({
      sleeps: [sleep("s1", "2026-12-27T06:30:00.000Z")],
      recoveries: [{ cycle_id: 1, sleep_id: "s1", score_state: "SCORED", score: { recovery_score: 77, resting_heart_rate: 52, hrv_rmssd_milli: 68.4, spo2_percentage: 96.4, skin_temp_celsius: 34 } }],
      cycles: [{ id: 1, start: "2026-12-27T06:35:00.000Z", timezone_offset: "+01:00", score_state: "SCORED", score: { strain: 12.43, kilojoule: 9000 } }],
      workouts: [{ id: "w1", start: "2026-12-27T17:00:00.000Z", end: "2026-12-27T17:45:00.000Z", timezone_offset: "+01:00", sport_name: "Running", score_state: "SCORED", score: { strain: 9, average_heart_rate: 150, kilojoule: 1800 } }],
    }, range);
    expect(d.date).toBe("2026-12-27");
    expect(d.sleepHours).toBe(6);
    expect(d.recovery).toBe(77);
    expect(d.hrv).toBe(68);
    expect(d.strain).toBe(12.4);
    expect(d.kcal).toBe(2151);
    expect(d.workouts[0]).toMatchObject({ sport: "running", minutes: 45 });
  });
  it("ignora siestas y registros no puntuados (ausente ≠ 0)", () => {
    const out = normalize({
      sleeps: [sleep("n1", "2026-12-27T15:00:00.000Z", { nap: true }), sleep("p1", "2026-12-28T06:30:00.000Z", { score_state: "PENDING_SCORE" })],
      recoveries: [{ cycle_id: 1, sleep_id: "p1", score_state: "UNSCORABLE" }],
      cycles: [], workouts: [],
    }, range);
    expect(out).toHaveLength(0);
  });
});

describe("tokens, aislamiento y sincronización", () => {
  let mem: MemoryAdapter;
  beforeEach(() => {
    mem = new MemoryAdapter();
    setStorageForTests(mem);
  });

  it("refresca bajo bloqueo y guarda el par rotado", async () => {
    await saveTokens("u1", { accessToken: "old", refreshToken: "r1", expiresAt: Date.now() - 1000, scope: "offline" });
    const f = vi.fn(async (_u: unknown, init?: RequestInit) => {
      expect(String(init?.body)).toContain("refresh_token=r1");
      return json({ access_token: "new", refresh_token: "r2", expires_in: 3600, scope: "offline" });
    });
    const t = await getAccessToken("u1", { fetchImpl: f as unknown as typeof fetch });
    expect(t).toBe("new");
    expect((await loadTokens("u1"))!.refreshToken).toBe("r2");
    expect(await getAccessToken("u1", { fetchImpl: f as unknown as typeof fetch })).toBe("new");
    expect(f).toHaveBeenCalledTimes(1); // el segundo uso reutiliza el token vigente
  });
  it("marca reconexión cuando el refresh token es rechazado", async () => {
    await saveTokens("u1", { accessToken: "old", refreshToken: "bad", expiresAt: 0, scope: "" });
    await mem.set(K.sync("u1"), { ...emptySync(), state: "connected" });
    const f = vi.fn(async () => json({ error: "invalid_grant" }, { status: 400 }));
    await expect(getAccessToken("u1", { fetchImpl: f as unknown as typeof fetch })).rejects.toBeInstanceOf(NeedsReconnect);
    expect((await getSyncMeta("u1")).state).toBe("needs_reconnect");
  });
  it("los tokens de un usuario no se pueden leer como de otro", async () => {
    await saveTokens("u1", { accessToken: "a", refreshToken: "r", expiresAt: 1, scope: "" });
    const blob = await mem.get(K.whoopTokens("u1"));
    await mem.set(K.whoopTokens("u2"), blob);
    await expect(loadTokens("u2")).rejects.toThrow();
  });

  it("sincroniza con un cliente simulado y escribe solo en el espacio del usuario", async () => {
    const today = "2026-12-27";
    await mem.set(K.sync("u1"), { ...emptySync(), state: "connected" });
    const fake = {
      requests: 0,
      collect: async (path: string) => {
        fake.requests++;
        if (path === "/v2/activity/sleep") return [{ id: "s1", start: "2026-12-26T22:00:00.000Z", end: "2026-12-27T06:00:00.000Z", timezone_offset: "+00:00", nap: false, score_state: "SCORED", score: { stage_summary: { total_light_sleep_time_milli: 4 * 3.6e6, total_slow_wave_sleep_time_milli: 1.5 * 3.6e6, total_rem_sleep_time_milli: 1.5 * 3.6e6, total_awake_time_milli: 3.6e5 }, sleep_performance_percentage: 88 } }];
        if (path === "/v2/recovery") return [{ cycle_id: 1, sleep_id: "s1", score_state: "SCORED", score: { recovery_score: 70, hrv_rmssd_milli: 60, resting_heart_rate: 54 } }];
        return [];
      },
    } as unknown as WhoopClient;
    const r = await syncUser("u1", { mode: "incremental", tz: "UTC", client: fake, now: new Date(`${today}T12:00:00Z`) });
    expect(r.ok).toBe(true);
    const days = await readDays("u1", "2026-12-01", today);
    expect(days.find((d) => d.date === today)!.recovery).toBe(70);
    expect(await readDays("u2", "2026-01-01", today)).toEqual([]);
    expect((await getSyncMeta("u1")).lastSyncOk).toBe(true);
    expect(await fetchWindow(fake, "2026-12-20", today)).toHaveLength(1);
  });

  it("backfill avanza por ventanas y termina", async () => {
    await mem.set(K.sync("u1"), { ...emptySync(), state: "connected" });
    const fake = { requests: 0, collect: async () => [] } as unknown as WhoopClient;
    const r = await syncUser("u1", { mode: "backfill", tz: "UTC", client: fake, budgetMs: 60_000, now: new Date("2026-12-27T12:00:00Z") });
    expect(r.backfillDone).toBe(true);
    expect(r.backfillOldest! <= "2025-11-22").toBe(true);
  });

  it("no sincroniza si no está conectado", async () => {
    const r = await syncUser("nadie", { mode: "incremental", tz: "UTC" });
    expect(r.ok).toBe(false);
  });

  it("crea usuario una sola vez, exporta sin tokens y borra todo", async () => {
    const a = await getOrCreateUser({ provider: "google", sub: "123", email: "a@x.com", name: "A" });
    const b = await getOrCreateUser({ provider: "google", sub: "123", email: "a@x.com", name: "A" });
    const c = await getOrCreateUser({ provider: "google", sub: "999", email: "c@x.com", name: "C" });
    expect(a).toBe(b);
    expect(c).not.toBe(a);
    await saveTokens(a, { accessToken: "AT", refreshToken: "RT", expiresAt: 1, scope: "" });
    await mem.hset(K.journal(a), "2026-12-01", { date: "2026-12-01" });
    await mem.set(K.sync(a), { ...emptySync(), state: "connected", whoopUserId: "77" });
    await mem.set(K.idxWhoop("77"), a);
    const exp = await exportUser(a);
    expect(JSON.stringify(exp)).not.toContain("AT");
    expect(exp.journal).toHaveLength(1);
    await deleteUserData(a);
    expect(await mem.get(K.whoopTokens(a))).toBeNull();
    expect(await mem.get(K.idxWhoop("77"))).toBeNull();
    expect(await mem.get(K.idxProvider("google", "123"))).toBeNull();
    expect(await mem.get(K.profile(c))).not.toBeNull(); // otro usuario intacto
  });

  it("documentos con versión: CAS rechaza escrituras obsoletas", async () => {
    const k = "doc";
    expect(await mem.casDoc(k, 0, { a: 1 })).toEqual({ ok: true, rev: 1 });
    expect(await mem.casDoc(k, 0, { a: 2 })).toEqual({ ok: false, rev: 1 });
    expect((await mem.getDoc<{ a: number }>(k))!.data.a).toBe(1);
  });

  it("límite de uso por ventana", async () => {
    const res = [];
    for (let i = 0; i < 4; i++) res.push(await rateLimit("t", "u", 3, 60));
    expect(res.map((r) => r.ok)).toEqual([true, true, true, false]);
  });
});
