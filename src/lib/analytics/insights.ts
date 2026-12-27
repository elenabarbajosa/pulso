// Análisis derivado: factores de estilo de vida, correlaciones e insights con plantillas de texto.
// Todo es determinista y se calcula en el dispositivo/servidor propio. No se envía nada a una IA.
import type { EnrichedDay, MetricKey, Range } from "../types";
import { addDays, inRange } from "../time";
import { baselineOf, coverage, linearTrend, mean, pearson, rolling, valid, welch, type Corr, type Welch } from "./stats";
import { METRICS, series, valueOf } from "./metrics";

export const daysIn = (days: EnrichedDay[], r: Range) => days.filter((d) => inRange(d.date, r));

// ───────── factores ─────────

export type Factor = "alcohol" | "caffeineHigh" | "stressHigh" | "travel";

function flag(d: EnrichedDay, f: Factor): boolean | null {
  const j = d.journal;
  if (!j) return null;
  switch (f) {
    case "alcohol":
      return j.alcohol;
    case "caffeineHigh":
      return j.caffeine == null ? null : j.caffeine >= 4;
    case "stressHigh":
      return j.stress == null ? null : j.stress >= 4;
    case "travel":
      return j.city != null;
  }
}

/**
 * Efecto de un factor sobre una métrica.
 * - alcohol / cafeína / estrés: se compara la métrica del DÍA SIGUIENTE (la noche posterior al hábito, lag 1).
 * - viaje: se compara la métrica del MISMO día.
 * Es una asociación observacional, no causal.
 */
export function factorEffect(days: EnrichedDay[], f: Factor, metric: MetricKey): Welch | null {
  const lag = f === "travel" ? 0 : 1;
  const byDate = new Map(days.map((d) => [d.date, d]));
  const withF: (number | null)[] = [];
  const without: (number | null)[] = [];
  for (const d of days) {
    const fl = flag(d, f);
    if (fl == null) continue;
    const target = lag ? byDate.get(addDays(d.date, lag)) : d;
    if (!target) continue;
    (fl ? withF : without).push(valueOf(target, metric));
  }
  return welch(withF, without, 5);
}

export function factorDays(days: EnrichedDay[], f: Factor): number {
  return days.filter((d) => flag(d, f) === true).length;
}

// ───────── correlaciones ─────────

export interface CorrCell {
  a: MetricKey;
  b: MetricKey;
  corr: Corr | null;
}

/** Correlaciones entre métricas del mismo día (se ignoran pares con < 8 datos). */
export function correlationPairs(days: EnrichedDay[], keys: MetricKey[]): CorrCell[] {
  const out: CorrCell[] = [];
  for (let i = 0; i < keys.length; i++)
    for (let j = i + 1; j < keys.length; j++)
      out.push({ a: keys[i], b: keys[j], corr: pearson(series(days, keys[i]), series(days, keys[j])) });
  return out;
}

/** Strain de hoy vs. recuperación de mañana. */
export function strainToNextRecovery(days: EnrichedDay[]): Corr | null {
  const xs: (number | null)[] = [];
  const ys: (number | null)[] = [];
  for (let i = 0; i < days.length - 1; i++) {
    xs.push(days[i].strain);
    ys.push(days[i + 1].recovery);
  }
  return pearson(xs, ys);
}

// ───────── insights ─────────

export type InsightKind = "trend" | "change" | "factor" | "coverage" | "pattern";

export interface Insight {
  id: string;
  kind: InsightKind;
  tone: "info" | "good" | "watch";
  /** clave i18n de `ins.*` */
  key: string;
  params: Record<string, string | number>;
  /** Recordatorio metodológico opcional */
  caveat?: "association" | "baseline";
}

const sgn = (v: number) => (v >= 0 ? "+" : "−");

export function generateInsights(allDays: EnrichedDay[], range: Range): Insight[] {
  const out: Insight[] = [];
  const days = daysIn(allDays, range);
  if (days.length < 14) {
    out.push({ id: "short", kind: "coverage", tone: "info", key: "ins.short", params: { n: days.length } });
    return out;
  }

  // 1) Cobertura de datos
  for (const k of ["recovery", "sleepHours", "hrv"] as MetricKey[]) {
    const cov = coverage(series(days, k));
    if (cov < 0.8) {
      out.push({ id: `cov-${k}`, kind: "coverage", tone: "watch", key: "ins.coverage", params: { metric: k, pct: Math.round(cov * 100) } });
    }
  }

  // 2) Cambios recientes: media 7 d vs. línea base del resto del periodo (en DT propias)
  for (const k of ["hrv", "rhr", "recovery", "sleepHours"] as MetricKey[]) {
    const last7 = days.slice(-7);
    const rest = days.slice(0, -7);
    const base = baselineOf(series(rest, k), 14);
    const m7 = mean(series(last7, k));
    if (!base || m7 == null || base.sd === 0 || valid(series(last7, k)).length < 4) continue;
    const z = (m7 - base.mean) / base.sd;
    if (Math.abs(z) >= 1) {
      const fav = METRICS[k].good === "none" ? 0 : (z > 0) === (METRICS[k].good === "up") ? 1 : -1;
      out.push({
        id: `chg-${k}`,
        kind: "change",
        tone: fav < 0 ? "watch" : fav > 0 ? "good" : "info",
        key: `ins.change.${z > 0 ? "up" : "down"}`,
        params: { metric: k, dir: z > 0 ? "up" : "down", cur: +m7.toFixed(METRICS[k].decimals), base: +base.mean.toFixed(METRICS[k].decimals), z: +Math.abs(z).toFixed(1) },
        caveat: "baseline",
      });
    }
  }

  // 3) Tendencias (≥ 30 días, p < 0,05, pendiente por semana)
  if (days.length >= 30) {
    for (const k of ["hrv", "rhr", "sleepHours", "recovery"] as MetricKey[]) {
      const tr = linearTrend(series(days, k), 20);
      const avg = mean(series(days, k));
      if (!tr || tr.p >= 0.05 || avg == null) continue;
      const perWeek = tr.slope * 7;
      if (Math.abs(perWeek) / Math.abs(avg || 1) < 0.01) continue;
      out.push({
        id: `trend-${k}`,
        kind: "trend",
        tone: "info",
        key: `ins.trend.${perWeek > 0 ? "up" : "down"}`,
        params: { metric: k, dir: perWeek > 0 ? "up" : "down", perWeek: +Math.abs(perWeek).toFixed(METRICS[k].decimals + 1), days: days.length },
        caveat: "association",
      });
    }
  }

  // 4) Factores de estilo de vida (necesitan diario)
  const alc = factorEffect(allDays, "alcohol", "hrv");
  if (alc && alc.p < 0.1 && alc.meanB !== 0) {
    out.push({
      id: "f-alc",
      kind: "factor",
      tone: alc.diff < 0 ? "watch" : "info",
      key: "ins.alcohol",
      params: { pct: `${sgn(alc.diff)}${Math.abs((alc.diff / alc.meanB) * 100).toFixed(0)}`, nA: alc.nA, p: alc.p.toFixed(3) },
      caveat: "association",
    });
  }
  const trip = factorEffect(allDays, "travel", "recovery");
  if (trip && trip.p < 0.1) {
    out.push({
      id: "f-trip",
      kind: "factor",
      tone: trip.diff < 0 ? "watch" : "info",
      key: "ins.travel",
      params: { diff: `${sgn(trip.diff)}${Math.abs(trip.diff).toFixed(0)}`, nA: trip.nA, p: trip.p.toFixed(3) },
      caveat: "association",
    });
  }
  const str = factorEffect(allDays, "stressHigh", "recovery");
  if (str && str.p < 0.1) {
    out.push({
      id: "f-stress",
      kind: "factor",
      tone: str.diff < 0 ? "watch" : "info",
      key: "ins.stress",
      params: { diff: `${sgn(str.diff)}${Math.abs(str.diff).toFixed(0)}`, nA: str.nA, p: str.p.toFixed(3) },
      caveat: "association",
    });
  }

  // 5) Patrón semanal de sueño
  const sleepW = weekdayRange(days, "sleepHours");
  if (sleepW && sleepW.spread >= 0.5) {
    out.push({ id: "p-wd", kind: "pattern", tone: "info", key: "ins.weekday", params: { best: sleepW.best, worst: sleepW.worst, spread: +sleepW.spread.toFixed(1) } });
  }

  // 6) Recuperación suavizada
  const r7 = rolling(series(days, "recovery"), 7);
  const lastR = [...r7].reverse().find((v) => v != null);
  if (lastR != null) out.push({ id: "r7", kind: "pattern", tone: "info", key: "ins.rolling", params: { v: Math.round(lastR) } });

  return out.slice(0, 8);
}

function weekdayRange(days: EnrichedDay[], k: MetricKey) {
  const buckets: number[][] = Array.from({ length: 7 }, () => []);
  for (const d of days) {
    const v = valueOf(d, k);
    if (v == null) continue;
    const wd = (new Date(d.date + "T00:00:00Z").getUTCDay() + 6) % 7;
    buckets[wd].push(v);
  }
  if (buckets.some((b) => b.length < 4)) return null;
  const m = buckets.map((b) => mean(b)!);
  const mx = Math.max(...m);
  const mn = Math.min(...m);
  return { best: m.indexOf(mx), worst: m.indexOf(mn), spread: mx - mn };
}
