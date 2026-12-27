// Generación de informes (datos). Pura y testeable; la presentación vive en la página /app/reports.
import type { EnrichedDay, MetricKey, Range } from "./types";
import { daysIn, generateInsights, max, mean, min, series, tripsOf, valid, type Insight, type Trip } from "./analytics";
import { addDays, diffDays, monthStart, previousRange, yearStart } from "./time";
import { csvCell, num } from "./format";
import type { Locale } from "./types";

export type ReportType = "daily" | "weekly" | "monthly" | "quarterly" | "annual";

export function reportRange(type: ReportType, anchor: string, today: string): Range {
  const cap = (to: string) => (to > today ? today : to);
  switch (type) {
    case "daily":
      return { from: anchor, to: anchor };
    case "weekly":
      return { from: addDays(anchor, -6), to: anchor };
    case "monthly": {
      const from = monthStart(anchor);
      const d = new Date(Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7), 0));
      return { from, to: cap(d.toISOString().slice(0, 10)) };
    }
    case "quarterly": {
      const m = +anchor.slice(5, 7);
      const q0 = Math.floor((m - 1) / 3) * 3 + 1;
      const from = `${anchor.slice(0, 4)}-${String(q0).padStart(2, "0")}-01`;
      const end = new Date(Date.UTC(+anchor.slice(0, 4), q0 + 2, 0)).toISOString().slice(0, 10);
      return { from, to: cap(end) };
    }
    case "annual":
      return { from: yearStart(anchor), to: cap(`${anchor.slice(0, 4)}-12-31`) };
  }
}

export interface ReportRow {
  key: MetricKey;
  mean: number | null;
  min: number | null;
  max: number | null;
  n: number;
  prevMean: number | null;
  diff: number | null;
}

export interface Report {
  type: ReportType;
  range: Range;
  prev: Range;
  nDays: number;
  rows: ReportRow[];
  workouts: { count: number; minutes: number; bySport: [string, number][] };
  trips: Trip[];
  journalDays: number;
  insights: Insight[];
  coverage: number;
}

export const REPORT_METRICS: MetricKey[] = ["recovery", "hrv", "rhr", "spo2", "resp", "skinTemp", "sleepHours", "sleepPerf", "deepH", "remH", "strain", "kcal"];

export function buildReport(days: EnrichedDay[], type: ReportType, anchor: string, today: string): Report {
  const range = reportRange(type, anchor, today);
  const prev = previousRange(range);
  const cur = daysIn(days, range);
  const pv = daysIn(days, prev);
  const rows: ReportRow[] = REPORT_METRICS.map((key) => {
    const m = mean(series(cur, key));
    const pm = mean(series(pv, key));
    return { key, mean: m, min: min(series(cur, key)), max: max(series(cur, key)), n: valid(series(cur, key)).length, prevMean: pm, diff: m != null && pm != null ? m - pm : null };
  });
  const ws = cur.flatMap((d) => d.workouts);
  const by = new Map<string, number>();
  ws.forEach((w) => by.set(w.sport, (by.get(w.sport) ?? 0) + w.minutes));
  const nDays = diffDays(range.from, range.to) + 1;
  return {
    type, range, prev, nDays, rows,
    workouts: { count: ws.length, minutes: ws.reduce((a, w) => a + w.minutes, 0), bySport: [...by.entries()].sort((a, b) => b[1] - a[1]) },
    trips: tripsOf(cur),
    journalDays: cur.filter((d) => d.journal).length,
    insights: nDays >= 14 ? generateInsights(days.filter((d) => d.date <= range.to), range) : [],
    coverage: nDays ? valid(series(cur, "recovery")).length / nDays : 0,
  };
}

/** CSV con separador ";" y coma decimal en español (abre bien en Excel ES); "," y punto en inglés. */
export function reportCsv(days: EnrichedDay[], range: Range, locale: Locale, header: Record<string, string>): string {
  const sep = locale === "es" ? ";" : ",";
  const keys: MetricKey[] = ["recovery", "hrv", "rhr", "spo2", "skinTemp", "resp", "sleepHours", "sleepPerf", "sleepEff", "sleepCons", "deepH", "remH", "strain", "kcal"];
  const lines = [["date", ...keys, "workouts", "alcohol", "caffeine", "stress", "city"].map((k) => csvCell(header[k] ?? k)).join(sep)];
  for (const d of daysIn(days, range)) {
    const f = (v: number | null, dec: number) => (v == null ? "" : num(v, dec, locale));
    lines.push([
      d.date, ...keys.map((k) => f(d[k], k === "spo2" || k === "skinTemp" || k === "resp" || k === "sleepHours" || k === "deepH" || k === "remH" || k === "strain" ? 1 : 0)),
      d.workouts.map((w) => `${w.sport} ${w.minutes}min`).join(" | "),
      d.journal ? (d.journal.alcohol ? "1" : "0") : "", d.journal?.caffeine ?? "", d.journal?.stress ?? "", d.journal?.city ?? "",
    ].map(csvCell).join(sep));
  }
  return "\ufeff" + lines.join("\r\n"); // BOM para que Excel detecte UTF-8
}
