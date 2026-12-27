// Normalización de respuestas WHOOP v2 → DayRecord. Sin dependencias de servidor (testeable y reutilizable).
import type { DayRecord, Workout } from "./types";
import { localDateFromIso } from "./time";

export interface WCycle {
  id: number | string;
  start: string;
  end?: string | null;
  timezone_offset?: string;
  score_state?: string;
  score?: { strain?: number; kilojoule?: number; average_heart_rate?: number; max_heart_rate?: number };
}
export interface WRecovery {
  cycle_id: number | string;
  sleep_id: string;
  score_state?: string;
  score?: { recovery_score?: number; resting_heart_rate?: number; hrv_rmssd_milli?: number; spo2_percentage?: number; skin_temp_celsius?: number; user_calibrating?: boolean };
}
export interface WSleep {
  id: string;
  cycle_id?: number | string;
  start: string;
  end: string;
  timezone_offset?: string;
  nap?: boolean;
  score_state?: string;
  score?: {
    stage_summary?: {
      total_in_bed_time_milli?: number;
      total_awake_time_milli?: number;
      total_light_sleep_time_milli?: number;
      total_slow_wave_sleep_time_milli?: number;
      total_rem_sleep_time_milli?: number;
    };
    respiratory_rate?: number;
    sleep_performance_percentage?: number;
    sleep_consistency_percentage?: number;
    sleep_efficiency_percentage?: number;
  };
}
export interface WWorkout {
  id: string;
  start: string;
  end: string;
  timezone_offset?: string;
  sport_name?: string;
  score_state?: string;
  score?: { strain?: number; average_heart_rate?: number; max_heart_rate?: number; kilojoule?: number };
}

const H = 3_600_000;
const scored = (s?: string) => s === "SCORED"; // PENDING_SCORE / UNSCORABLE → dato ausente, no 0
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const r1 = (v: number) => Math.round(v * 10) / 10;

export const emptyDay = (date: string): DayRecord => ({
  date, recovery: null, hrv: null, rhr: null, spo2: null, skinTemp: null, resp: null,
  sleepHours: null, sleepPerf: null, sleepEff: null, sleepCons: null, deepH: null, remH: null, lightH: null, awakeH: null,
  strain: null, kcal: null, workouts: [],
});

/**
 * Criterio de asignación de día (SUPUESTO a validar con una cuenta real):
 *  - sueño principal (no siesta) y su recuperación → fecha local del DESPERTAR (`end`);
 *  - ciclo (strain/kcal) → fecha local de su inicio (`start`);
 *  - entrenos → fecha local de su inicio.
 */
export function normalize(input: { cycles: WCycle[]; recoveries: WRecovery[]; sleeps: WSleep[]; workouts: WWorkout[] }, range: { from: string; to: string }): DayRecord[] {
  const days = new Map<string, DayRecord>();
  const day = (d: string) => {
    let x = days.get(d);
    if (!x) days.set(d, (x = emptyDay(d)));
    return x;
  };

  const sleepDate = new Map<string, string>();
  for (const s of input.sleeps) {
    if (s.nap || !scored(s.score_state) || !s.score) continue;
    const date = localDateFromIso(s.end, s.timezone_offset);
    const prev = day(date);
    const st = s.score.stage_summary;
    const asleepMs = st ? (st.total_light_sleep_time_milli ?? 0) + (st.total_slow_wave_sleep_time_milli ?? 0) + (st.total_rem_sleep_time_milli ?? 0) : null;
    // Si hay varios sueños no-siesta en el mismo día, se conserva el más largo
    if (prev.sleepHours != null && asleepMs != null && asleepMs / H <= prev.sleepHours) continue;
    sleepDate.set(s.id, date);
    if (st && asleepMs != null) {
      prev.sleepHours = r1(asleepMs / H);
      prev.deepH = r1((st.total_slow_wave_sleep_time_milli ?? 0) / H);
      prev.remH = r1((st.total_rem_sleep_time_milli ?? 0) / H);
      prev.lightH = r1((st.total_light_sleep_time_milli ?? 0) / H);
      prev.awakeH = r1((st.total_awake_time_milli ?? 0) / H);
    }
    prev.sleepPerf = num(s.score.sleep_performance_percentage);
    prev.sleepEff = num(s.score.sleep_efficiency_percentage);
    prev.sleepCons = num(s.score.sleep_consistency_percentage);
    prev.resp = num(s.score.respiratory_rate);
  }

  for (const r of input.recoveries) {
    if (!scored(r.score_state) || !r.score) continue;
    const date = sleepDate.get(r.sleep_id);
    if (!date) continue; // recuperación sin su sueño en la ventana: se completará en otra ventana
    const d = day(date);
    d.recovery = num(r.score.recovery_score);
    d.hrv = num(r.score.hrv_rmssd_milli) != null ? Math.round(r.score.hrv_rmssd_milli as number) : null;
    d.rhr = num(r.score.resting_heart_rate);
    d.spo2 = num(r.score.spo2_percentage);
    d.skinTemp = num(r.score.skin_temp_celsius);
  }

  for (const c of input.cycles) {
    if (!scored(c.score_state) || !c.score) continue;
    const d = day(localDateFromIso(c.start, c.timezone_offset));
    d.strain = num(c.score.strain) != null ? r1(c.score.strain as number) : null;
    d.kcal = num(c.score.kilojoule) != null ? Math.round((c.score.kilojoule as number) / 4.184) : null;
  }

  for (const w of input.workouts) {
    if (!scored(w.score_state)) continue;
    const d = day(localDateFromIso(w.start, w.timezone_offset));
    const minutes = Math.max(0, Math.round((Date.parse(w.end) - Date.parse(w.start)) / 60_000));
    const item: Workout = {
      id: w.id,
      sport: (w.sport_name ?? "other").toLowerCase(),
      minutes,
      strain: num(w.score?.strain),
      avgHr: num(w.score?.average_heart_rate),
      maxHr: num(w.score?.max_heart_rate),
      kcal: num(w.score?.kilojoule) != null ? Math.round((w.score!.kilojoule as number) / 4.184) : null,
    };
    if (!d.workouts.some((x) => x.id === item.id)) d.workouts.push(item);
  }

  return [...days.values()].filter((d) => d.date >= range.from && d.date <= range.to).sort((a, b) => a.date.localeCompare(b.date));
}
