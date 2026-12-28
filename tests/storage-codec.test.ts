import { describe, expect, it, vi } from "vitest";
import { decodeStored } from "@/lib/server/storage/codec";
import { MemoryAdapter } from "@/lib/server/storage/memory";
import { setStorageForTests, K } from "@/lib/server/storage";
import { readDays } from "@/lib/server/whoop/sync";
import { emptyDay } from "@/lib/whoop-normalize";

describe("decodeStored", () => {
  it("parses JSON objects and already-deserialized values", () => {
    expect(decodeStored({ a: 1 })).toEqual({ a: 1 });
    expect(decodeStored('{"a":1}')).toEqual({ a: 1 });
    expect(decodeStored('"hello"')).toBe("hello");
  });
  it("unwraps double-encoded JSON strings", () => {
    const inner = JSON.stringify({ date: "2026-01-01" });
    expect(decodeStored(JSON.stringify(inner))).toEqual({ date: "2026-01-01" });
  });
  it("treats legacy unquoted ISO dates as plain strings (not JSON.parse)", () => {
    expect(decodeStored("2024-01-01")).toBe("2024-01-01");
  });
  it("returns null when a JSON document is invalid", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(decodeStored('{"broken"')).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("hgetall resilience", () => {
  it("readDays skips corrupt hash fields and keeps valid days", async () => {
    const mem = new MemoryAdapter();
    setStorageForTests(mem);
    const uid = "u-corrupt";
    const good = { ...emptyDay("2026-01-02"), recovery: 72 };
    await mem.hset(K.days(uid), good.date, good);
    const hashes = (mem as unknown as { hashes: Map<string, Map<string, string>> }).hashes;
    hashes.get(K.days(uid))!.set("2026-01-01", "2026-01-01");
    const days = await readDays(uid, "2026-01-01", "2026-01-02");
    expect(days).toHaveLength(1);
    expect(days[0].date).toBe("2026-01-02");
    expect(days[0].recovery).toBe(72);
  });
});