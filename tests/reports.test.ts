import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { generateDemo } from "@/lib/demo/generator";
import { enrich } from "@/lib/analytics";
import { buildReport, reportCsv, reportRange } from "@/lib/reports";
import { radarAxes } from "@/lib/analytics/huella";
import { normalizeToRange } from "@/lib/analytics/huella";
import { CATALOG } from "@/lib/dashboard/catalog";

const TODAY = "2026-12-27";
const demo = generateDemo(TODAY);
const days = enrich(demo.days, demo.journal);

describe("informes", () => {
  it("rangos coherentes y nunca futuros", () => {
    for (const t of ["daily", "weekly", "monthly", "quarterly", "annual"] as const) {
      const r = reportRange(t, TODAY, TODAY);
      expect(r.from <= r.to).toBe(true);
      expect(r.to <= TODAY).toBe(true);
    }
    expect(reportRange("monthly", "2026-03-15", TODAY)).toEqual({ from: "2026-03-01", to: "2026-03-31" });
  });
  it("buildReport devuelve medias dentro de [min,max] y compara con el periodo anterior", () => {
    const r = buildReport(days, "monthly", "2026-11-15", TODAY);
    for (const row of r.rows) {
      if (row.mean != null) {
        expect(row.mean).toBeGreaterThanOrEqual(row.min!);
        expect(row.mean).toBeLessThanOrEqual(row.max!);
        expect(row.n).toBeGreaterThan(0);
      }
    }
  });
  it("CSV: coma decimal y ; en es, . y , en en; con cabecera y sin fugas de fórmulas", () => {
    const range = { from: "2026-12-01", to: "2026-12-07" };
    const es = reportCsv(days, range, "es", {});
    const en = reportCsv(days, range, "en", {});
    expect(es.split("\n")[0]).toContain(";");
    expect(en.split("\n")[0]).toContain(",");
    expect(es.split("\n").length).toBe(8);
    expect(es).toMatch(/\d,\d/);
    for (const line of es.split("\n").slice(1)) expect(line.startsWith("=")).toBe(false);
  });
});

describe("radar Huella", () => {
  it("normaliza dentro de 0,18-0,96 e invierte los ejes inversos", () => {
    expect(normalizeToRange(0, 0, 10, false)).toBeCloseTo(0.18);
    expect(normalizeToRange(10, 0, 10, false)).toBeCloseTo(0.96);
    expect(normalizeToRange(0, 0, 10, true)).toBeCloseTo(0.96);
    expect(normalizeToRange(5, 5, 5, false)).toBeCloseTo(0.57);
  });
  it("seis ejes con valores acotados", () => {
    const axes = radarAxes(days);
    expect(axes).toHaveLength(6);
    for (const a of axes) for (const v of [a.cur, a.base]) if (v != null) {
      expect(v).toBeGreaterThanOrEqual(0.18 - 1e-9);
      expect(v).toBeLessThanOrEqual(0.96 + 1e-9);
    }
  });
});

describe("registro de widgets", () => {
  it("cada widget del catálogo tiene componente y viceversa", () => {
    const src = readFileSync("src/components/widgets/registry.tsx", "utf8");
    const block = src.slice(src.indexOf("COMPONENTS"), src.indexOf("REGISTERED_IDS"));
    const keys = [...block.matchAll(/^\s*"?([a-z0-9-]+)"?\s*:/gm)].map((m) => m[1]);
    expect(keys.sort()).toEqual(CATALOG.map((m) => m.id).sort());
  });
});
