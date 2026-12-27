import { describe, expect, it } from "vitest";
import { baselineOf, delta, linearTrend, mean, pearson, rolling, sd, statusFromZ, tTwoSidedP, valid, welch, zScore } from "@/lib/analytics/stats";
import { addDays, diffDays, eachDay, localDateFromIso, previousRange, resolvePeriod, weekday } from "@/lib/time";
import { generateDemo } from "@/lib/demo/generator";
import { enrich, factorEffect, generateInsights, snapshot, tripsOf } from "@/lib/analytics";
import { csvCell, dmy, hm, num } from "@/lib/format";

describe("estadística básica", () => {
  it("ignora nulos (no son ceros)", () => {
    expect(mean([2, null, 4, undefined])).toBe(3);
    expect(valid([1, null, NaN, 2])).toEqual([1, 2]);
    expect(mean([null, null])).toBeNull();
  });
  it("desviación típica muestral", () => {
    expect(sd([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
    expect(sd([1])).toBeNull();
  });
  it("media móvil exige cobertura mínima", () => {
    const r = rolling([1, null, null, null, 5], 3, 0.6);
    expect(r[2]).toBeNull();
    expect(rolling([1, 2, 3], 3)[2]).toBe(2);
  });
  it("p-valor t de Student coincide con valores de referencia", () => {
    expect(tTwoSidedP(2.228, 10)).toBeCloseTo(0.05, 2);
    expect(tTwoSidedP(0, 10)).toBeCloseTo(1, 5);
    expect(tTwoSidedP(12.706, 1)).toBeCloseTo(0.05, 2);
  });
  it("pearson: relación perfecta y independiente", () => {
    const x = Array.from({ length: 20 }, (_, i) => i);
    expect(pearson(x, x.map((v) => 2 * v + 1))!.r).toBeCloseTo(1, 6);
    expect(pearson(x, x.map((v) => -v))!.r).toBeCloseTo(-1, 6);
    expect(pearson([1, 2, 3], [1, 2, 3])).toBeNull(); // n < 8
    expect(pearson(x, x.map(() => 5))).toBeNull(); // varianza nula
  });
  it("pearson empareja por pares completos", () => {
    const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, null];
    const y = [2, 4, 6, 8, null, 12, 14, 16, 18, 20, 22];
    expect(pearson(x, y)!.n).toBe(9);
  });
  it("tendencia lineal detecta pendiente", () => {
    const t = linearTrend(Array.from({ length: 40 }, (_, i) => 50 + i * 0.5 + (i % 2)))!;
    expect(t.slope).toBeCloseTo(0.5, 1);
    expect(t.p).toBeLessThan(0.001);
  });
  it("Welch: dos grupos claramente distintos", () => {
    const a = [50, 52, 51, 49, 50, 53];
    const b = [70, 72, 71, 69, 70, 73];
    const w = welch(a, b)!;
    expect(w.diff).toBeCloseTo(-20, 0);
    expect(w.p).toBeLessThan(0.001);
    expect(welch([1, 2], b)).toBeNull();
  });
  it("línea base y estado respecto al rango personal (no umbrales médicos)", () => {
    const b = baselineOf(Array.from({ length: 30 }, (_, i) => 60 + (i % 3)), 10)!;
    expect(statusFromZ(zScore(b.mean, b))).toBe("within");
    expect(statusFromZ(zScore(b.mean + 5 * b.sd, b))).toBe("outside");
    expect(statusFromZ(zScore(b.mean + 1.5 * b.sd, b))).toBe("watch");
    expect(baselineOf([1, 2, 3], 10)).toBeNull();
  });
  it("delta distingue ausente de cero", () => {
    expect(delta(10, 0).pct).toBeNull();
    expect(delta(null, 5).diff).toBeNull();
    expect(delta(55, 50).pct).toBeCloseTo(10, 5);
  });
});

describe("fechas", () => {
  it("aritmética y días de la semana", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(diffDays("2026-03-01", "2026-03-29")).toBe(28);
    expect(weekday("2024-01-01")).toBe(0); // lunes
    expect(eachDay("2026-01-30", "2026-02-02")).toHaveLength(4);
  });
  it("periodos y periodo anterior", () => {
    const r = resolvePeriod("30d", "2026-12-27");
    expect(r).toEqual({ from: "2026-11-28", to: "2026-12-27" });
    expect(previousRange(r)).toEqual({ from: "2026-10-29", to: "2026-11-27" });
    expect(resolvePeriod({ preset: "custom", from: "2030-01-01", to: "2030-02-01" }, "2026-12-27").to).toBe("2026-12-27");
  });
  it("fecha local desde ISO + offset WHOOP", () => {
    expect(localDateFromIso("2026-12-27T01:30:00.000Z", "-05:00")).toBe("2026-12-26");
    expect(localDateFromIso("2026-12-27T23:30:00.000Z", "+02:00")).toBe("2026-12-28");
  });
});

describe("formato español", () => {
  it("coma decimal, fecha dd/mm/aaaa y horas", () => {
    expect(num(7.4, 1)).toBe("7,4");
    expect(num(null)).toBe("—");
    expect(dmy("2026-12-27")).toBe("27/12/2026");
    expect(hm(7.4)).toBe("7\u00a0h\u00a024\u00a0min");
  });
  it("CSV neutraliza fórmulas y escapa", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(-3)).toBe("-3");
  });
});

describe("datos demo y analítica", () => {
  const end = "2026-12-27";
  const demo = generateDemo(end);
  const days = enrich(demo.days, demo.journal);

  it("es determinista y cubre ≥ 12 meses", () => {
    expect(generateDemo(end).days[100]).toEqual(demo.days[100]);
    expect(demo.days.length).toBeGreaterThanOrEqual(365);
    expect(demo.days.at(-1)!.date).toBe(end);
  });
  it("incluye ausencias (null) y variedad", () => {
    expect(demo.days.some((d) => d.recovery == null)).toBe(true);
    const rec = valid(demo.days.map((d) => d.recovery));
    expect(Math.min(...rec)).toBeLessThan(40);
    expect(Math.max(...rec)).toBeGreaterThan(85);
    expect(demo.days.filter((d) => d.workouts.length).length).toBeGreaterThan(100);
    expect(tripsOf(days).length).toBeGreaterThanOrEqual(6);
  });
  it("detecta el efecto del alcohol en la VFC al día siguiente", () => {
    const w = factorEffect(days, "alcohol", "hrv")!;
    expect(w.diff).toBeLessThan(-5);
    expect(w.p).toBeLessThan(0.01);
  });
  it("snapshot compara con la línea base de 30 días", () => {
    const s = snapshot(days, "hrv");
    expect(s.value).not.toBeNull();
    expect(s.baseline!.n).toBeGreaterThan(20);
  });
  it("genera insights con asociación, no causalidad, y con datos suficientes", () => {
    const ins = generateInsights(days, { from: addDays(end, -364), to: end });
    expect(ins.length).toBeGreaterThan(0);
    expect(ins.some((i) => i.id === "f-alc")).toBe(true);
    expect(ins.filter((i) => i.kind === "factor").every((i) => i.caveat === "association")).toBe(true);
    const few = generateInsights(days, { from: addDays(end, -5), to: end });
    expect(few[0].key).toBe("ins.short");
  });
});
