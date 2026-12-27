import type { DayRecord, EnrichedDay, JournalEntry, MetricKey } from "../types";
import { baselineOf, delta, mean, statusFromZ, zScore, type Baseline, type Delta, type RangeStatus } from "./stats";
import { series } from "./metrics";
import { addDays } from "../time";

export * from "./stats";
export * from "./metrics";
export * from "./insights";

export function enrich(days: DayRecord[], journal: JournalEntry[]): EnrichedDay[] {
  const j = new Map(journal.map((e) => [e.date, e]));
  return days.map((d) => ({ ...d, journal: j.get(d.date) ?? null }));
}

export interface MetricSnapshot {
  key: MetricKey;
  value: number | null;
  baseline: Baseline | null;
  z: number | null;
  status: RangeStatus | null;
  vsPrev: Delta;
}

/** Valor del último día con dato vs. línea base de 30 días anteriores (excluyéndolo). */
export function snapshot(days: EnrichedDay[], key: MetricKey, baseDays = 30): MetricSnapshot {
  const s = series(days, key);
  let idx = s.length - 1;
  while (idx >= 0 && s[idx] == null) idx--;
  const value = idx >= 0 ? (s[idx] as number) : null;
  const window = s.slice(Math.max(0, idx - baseDays), Math.max(0, idx));
  const baseline = baselineOf(window, 10);
  const z = value != null && baseline ? zScore(value, baseline) : null;
  const prevVal = idx > 0 ? s[idx - 1] : null;
  return { key, value, baseline, z, status: statusFromZ(z), vsPrev: delta(value, prevVal) };
}

/** Comparación de medias entre dos tramos de días. */
export function comparePeriods(cur: EnrichedDay[], prev: EnrichedDay[], key: MetricKey): Delta {
  return delta(mean(series(cur, key)), mean(series(prev, key)));
}

/** Viajes = tramos consecutivos con `journal.city`. */
export interface Trip {
  city: string;
  from: string;
  to: string;
  days: number;
}

export function tripsOf(days: EnrichedDay[]): Trip[] {
  const out: Trip[] = [];
  let cur: Trip | null = null;
  for (const d of days) {
    const city = d.journal?.city ?? null;
    if (city && cur && cur.city === city && addDays(cur.to, 1) === d.date) {
      cur.to = d.date;
      cur.days++;
    } else if (city) {
      cur = { city, from: d.date, to: d.date, days: 1 };
      out.push(cur);
    } else cur = null;
  }
  return out;
}
