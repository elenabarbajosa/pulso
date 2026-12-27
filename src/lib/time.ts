// Utilidades de fechas "YYYY-MM-DD" independientes del huso del servidor.
import type { PeriodPreset, PeriodSpec, Range } from "./types";

const DAY = 86_400_000;

export function isValidTz(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function todayIn(tz: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

const toUtc = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (s: string, n: number) => fromUtc(toUtc(s) + n * DAY);
export const diffDays = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / DAY);

/** Lunes = 0 … domingo = 6 */
export const weekday = (s: string) => (new Date(toUtc(s)).getUTCDay() + 6) % 7;

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  const n = diffDays(from, to);
  for (let i = 0; i <= n; i++) out.push(addDays(from, i));
  return out;
}

export const monthStart = (s: string) => s.slice(0, 8) + "01";
export const yearStart = (s: string) => s.slice(0, 5) + "01-01";

/** Convierte un instante ISO + `timezone_offset` de WHOOP ("-05:00") a fecha local. */
export function localDateFromIso(iso: string, offset: string | undefined): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) throw new Error(`Fecha inválida: ${iso}`);
  let mins = 0;
  const m = offset?.match(/^([+-])(\d{2}):?(\d{2})$/);
  if (m) mins = (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +m[3]);
  return fromUtc(t + mins * 60_000);
}

export function resolvePeriod(spec: PeriodSpec | PeriodPreset, today: string): Range {
  const s: PeriodSpec = typeof spec === "string" ? { preset: spec } : spec;
  switch (s.preset) {
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "90d":
      return { from: addDays(today, -89), to: today };
    case "365d":
      return { from: addDays(today, -364), to: today };
    case "mtd":
      return { from: monthStart(today), to: today };
    case "ytd":
      return { from: yearStart(today), to: today };
    case "custom": {
      const to = s.to && s.to <= today ? s.to : today;
      const from = s.from && s.from <= to ? s.from : addDays(to, -29);
      return { from, to };
    }
  }
}

/** Periodo inmediatamente anterior y de igual duración. */
export function previousRange(r: Range): Range {
  const n = diffDays(r.from, r.to) + 1;
  return { from: addDays(r.from, -n), to: addDays(r.from, -1) };
}

export const inRange = (d: string, r: Range) => d >= r.from && d <= r.to;
