import type { EnrichedDay, MetricKey } from "../types";

export type Origin = "measured" | "derived";

export interface MetricMeta {
  key: MetricKey;
  unit: string;
  decimals: number;
  /** Dirección que se considera favorable respecto a la propia línea base. */
  good: "up" | "down" | "none";
  origin: Origin;
  domain?: [number, number];
  group: "recovery" | "sleep" | "activity" | "physiology";
}

export const METRICS: Record<MetricKey, MetricMeta> = {
  recovery: { key: "recovery", unit: "%", decimals: 0, good: "up", origin: "derived", domain: [0, 100], group: "recovery" },
  hrv: { key: "hrv", unit: "ms", decimals: 0, good: "up", origin: "measured", group: "recovery" },
  rhr: { key: "rhr", unit: "lpm", decimals: 0, good: "down", origin: "measured", group: "recovery" },
  spo2: { key: "spo2", unit: "%", decimals: 1, good: "up", origin: "measured", group: "physiology" },
  skinTemp: { key: "skinTemp", unit: "°C", decimals: 1, good: "none", origin: "measured", group: "physiology" },
  resp: { key: "resp", unit: "rpm", decimals: 1, good: "down", origin: "measured", group: "physiology" },
  sleepHours: { key: "sleepHours", unit: "h", decimals: 1, good: "up", origin: "derived", group: "sleep" },
  sleepPerf: { key: "sleepPerf", unit: "%", decimals: 0, good: "up", origin: "derived", domain: [0, 100], group: "sleep" },
  sleepEff: { key: "sleepEff", unit: "%", decimals: 0, good: "up", origin: "derived", domain: [0, 100], group: "sleep" },
  sleepCons: { key: "sleepCons", unit: "%", decimals: 0, good: "up", origin: "derived", domain: [0, 100], group: "sleep" },
  deepH: { key: "deepH", unit: "h", decimals: 1, good: "up", origin: "derived", group: "sleep" },
  remH: { key: "remH", unit: "h", decimals: 1, good: "up", origin: "derived", group: "sleep" },
  strain: { key: "strain", unit: "", decimals: 1, good: "none", origin: "derived", domain: [0, 21], group: "activity" },
  kcal: { key: "kcal", unit: "kcal", decimals: 0, good: "none", origin: "derived", group: "activity" },
};

export const METRIC_KEYS = Object.keys(METRICS) as MetricKey[];

export const valueOf = (d: EnrichedDay, k: MetricKey): number | null => d[k] ?? null;
export const series = (days: EnrichedDay[], k: MetricKey) => days.map((d) => valueOf(d, k));

/** Semáforo recovery (convención WHOOP: ≥67 verde, ≥34 ámbar, <34 rojo). Es una convención de la app, no un umbral clínico. */
export function recoveryBand(v: number | null): "ok" | "warn" | "bad" | null {
  if (v == null) return null;
  return v >= 67 ? "ok" : v >= 34 ? "warn" : "bad";
}
