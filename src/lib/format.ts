import type { Locale } from "./types";

const loc = (l: Locale) => (l === "es" ? "es-ES" : "en-GB");

/** Número con coma decimal en español. `null` → "—". */
export function num(v: number | null | undefined, decimals = 0, l: Locale = "es"): string {
  if (v == null || Number.isNaN(v)) return "—";
  return new Intl.NumberFormat(loc(l), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  }).format(v);
}

export function signed(v: number | null | undefined, decimals = 0, l: Locale = "es"): string {
  if (v == null || Number.isNaN(v)) return "—";
  const s = num(Math.abs(v), decimals, l);
  const rounded = Number(Math.abs(v).toFixed(decimals));
  if (rounded === 0) return s; // evita «−0» y «+0»
  return v > 0 ? `+${s}` : `−${s}`;
}

/** Horas decimales → "7 h 24 min" (espacios inseparables para evitar saltos de línea) */
export function hm(h: number | null | undefined): string {
  if (h == null || Number.isNaN(h)) return "—";
  const total = Math.round(h * 60);
  const nbsp = "\u00a0";
  return `${Math.floor(total / 60)}${nbsp}h${nbsp}${String(total % 60).padStart(2, "0")}${nbsp}min`;
}

/** YYYY-MM-DD → dd/mm/aaaa */
export function dmy(s: string): string {
  return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
}

export function shortDate(s: string, l: Locale = "es"): string {
  const d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
  return new Intl.DateTimeFormat(loc(l), { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

export function monthLabel(s: string, l: Locale = "es"): string {
  const d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, 1));
  return new Intl.DateTimeFormat(loc(l), { month: "short", year: "2-digit", timeZone: "UTC" }).format(d);
}

export function weekdayShort(i: number, l: Locale = "es"): string {
  // 2024-01-01 fue lunes
  const d = new Date(Date.UTC(2024, 0, 1 + i));
  return new Intl.DateTimeFormat(loc(l), { weekday: "short", timeZone: "UTC" }).format(d).replace(".", "");
}

export function csvCell(v: unknown): string {
  if (v == null) return "";
  let s = String(v);
  // Mitigación de inyección de fórmulas en hojas de cálculo
  if (/^[=+\-@\t\r]/.test(s) && typeof v === "string") s = "'" + s;
  return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
