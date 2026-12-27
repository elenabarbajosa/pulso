// Índice "Huella": radar de 6 ejes normalizados frente al propio rango de 365 días.
// ⚠ Es una visualización compuesta propia, NO una medida clínica ni validada.
import type { EnrichedDay, MetricKey } from "../types";
import { mean, valid } from "./stats";

export interface RadarAxis {
  key: MetricKey;
  inverted: boolean;
  /** valor bruto del día de referencia */
  raw: number | null;
  /** media de los últimos 30 días */
  baseRaw: number | null;
  /** normalizados 0.18–0.96 (1 = mejor dentro de MI rango) */
  cur: number | null;
  base: number | null;
  min: number | null;
  max: number | null;
}

export const RADAR_AXES: { key: MetricKey; inverted: boolean }[] = [
  { key: "recovery", inverted: false },
  { key: "hrv", inverted: false },
  { key: "sleepPerf", inverted: false },
  { key: "rhr", inverted: true },
  { key: "spo2", inverted: false },
  { key: "resp", inverted: true },
];

const LO = 0.18;
const HI = 0.96;

export function normalizeToRange(v: number, min: number, max: number, inverted: boolean): number {
  if (max <= min) return (LO + HI) / 2;
  const t = (v - min) / (max - min);
  return LO + (HI - LO) * (inverted ? 1 - t : t);
}

/** `days` debe terminar en el día de referencia. Usa el último dato disponible de cada eje en los 7 últimos días. */
export function radarAxes(days: EnrichedDay[]): RadarAxis[] {
  const year = days.slice(-365);
  const last30 = days.slice(-30);
  return RADAR_AXES.map(({ key, inverted }) => {
    const vals = valid(year.map((d) => d[key]));
    const min = vals.length >= 30 ? Math.min(...vals) : null;
    const max = vals.length >= 30 ? Math.max(...vals) : null;
    const recent = valid(days.slice(-7).map((d) => d[key]));
    const raw = recent.length ? recent[recent.length - 1] : null;
    const baseRaw = mean(last30.map((d) => d[key]));
    const norm = (v: number | null) => (v != null && min != null && max != null ? normalizeToRange(v, min, max, inverted) : null);
    return { key, inverted, raw, baseRaw, cur: norm(raw), base: norm(baseRaw), min, max };
  });
}
