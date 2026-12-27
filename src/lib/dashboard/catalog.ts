// Catálogo de widgets (metadatos puros, sin React). Es la fuente de verdad del registro.
import type { MetricKey, PeriodPreset, SizeId } from "../types";

export type Category = "recovery" | "sleep" | "activity" | "physiology" | "advanced" | "lifestyle" | "insights";
export const CATEGORIES: Category[] = ["recovery", "sleep", "activity", "physiology", "advanced", "lifestyle", "insights"];

export interface SettingDef {
  key: string;
  type: "select" | "toggle";
  options?: string[]; // para select
  default: string | boolean;
}

export interface WidgetMeta {
  id: string;
  category: Category;
  /** Datos que necesita; si faltan en el periodo se muestra el estado vacío */
  requires: MetricKey[] | "journal" | "none";
  sizes: SizeId[];
  defaultSize: SizeId;
  viz: string[];
  defaultViz: string;
  /** ¿admite periodo propio? */
  period: boolean;
  settings?: SettingDef[];
  /** ¿combina datos de forma compuesta? → muestra metodología */
  composite?: boolean;
  /** origen de la plantilla de diseño */
  from?: "01" | "02" | "03" | "05" | "06";
}

const M = (id: string, category: Category, metric: MetricKey, viz: string[], defaultViz: string, from?: WidgetMeta["from"]): WidgetMeta => ({
  id, category, requires: [metric], sizes: ["S", "M", "L"], defaultSize: "M", viz, defaultViz, period: true, from,
  settings: viz.includes("line") || viz.includes("band") ? [{ key: "baseline", type: "toggle", default: true }] : undefined,
});

export const SIZE_GRID: Record<SizeId, { w: number; h: number }> = {
  S: { w: 3, h: 2 },
  M: { w: 6, h: 2 },
  L: { w: 6, h: 4 },
  W: { w: 12, h: 2 },
  XL: { w: 12, h: 4 },
};

export const CATALOG: WidgetMeta[] = [
  // Recuperación
  { ...M("recovery", "recovery", "recovery", ["ring", "value", "line", "bar"], "ring", "02"), sizes: ["S", "M", "L"], defaultSize: "S" },
  M("hrv", "recovery", "hrv", ["value", "line", "band", "bar"], "band", "05"),
  M("rhr", "recovery", "rhr", ["value", "line", "band", "bar"], "value", "05"),
  { id: "recovery-calendar", category: "recovery", requires: ["recovery"], sizes: ["L", "XL"], defaultSize: "XL", viz: ["calendar"], defaultViz: "calendar", period: false, from: "05" },
  // Sueño
  { ...M("sleep-duration", "sleep", "sleepHours", ["value", "bar", "line", "band"], "bar", "02"), settings: [{ key: "baseline", type: "toggle", default: true }, { key: "target", type: "toggle", default: true }] },
  { id: "sleep-stages", category: "sleep", requires: ["deepH", "remH"], sizes: ["M", "L", "XL"], defaultSize: "M", viz: ["stack", "share"], defaultViz: "stack", period: true, from: "02" },
  M("sleep-quality", "sleep", "sleepPerf", ["ring", "value", "line", "bar"], "ring", "02"),
  // Actividad
  M("strain", "activity", "strain", ["value", "bar", "line"], "bar", "02"),
  { id: "workouts", category: "activity", requires: "none", sizes: ["M", "L"], defaultSize: "M", viz: ["list", "bysport"], defaultViz: "list", period: true, from: "02" },
  { id: "strain-recovery", category: "activity", requires: ["strain", "recovery"], sizes: ["M", "L"], defaultSize: "M", viz: ["scatter"], defaultViz: "scatter", period: true, composite: true, from: "03" },
  // Fisiología
  M("spo2", "physiology", "spo2", ["value", "line", "band"], "value", "03"),
  M("skin-temp", "physiology", "skinTemp", ["value", "line", "band"], "value", "03"),
  M("resp", "physiology", "resp", ["value", "line", "band"], "value", "03"),
  { id: "health-monitor", category: "physiology", requires: ["hrv", "rhr", "spo2", "skinTemp", "resp"], sizes: ["M", "L", "XL"], defaultSize: "L", viz: ["table"], defaultViz: "table", period: false, from: "01" },
  // Analítica avanzada
  { id: "daily-summary", category: "advanced", requires: ["recovery", "sleepPerf", "strain"], sizes: ["M", "W", "XL"], defaultSize: "W", viz: ["rings"], defaultViz: "rings", period: false, from: "02" },
  { id: "kpi-strip", category: "advanced", requires: ["recovery", "hrv", "rhr", "sleepHours", "strain"], sizes: ["W"], defaultSize: "W", viz: ["strip"], defaultViz: "strip", period: true, from: "05" },
  { id: "huella-radar", category: "advanced", requires: ["recovery", "hrv", "sleepPerf", "rhr", "spo2", "resp"], sizes: ["L", "XL"], defaultSize: "L", viz: ["radar"], defaultViz: "radar", period: false, composite: true, from: "06" },
  {
    id: "weekday-pattern", category: "advanced", requires: "none", sizes: ["M", "L"], defaultSize: "M", viz: ["bar"], defaultViz: "bar", period: true, from: "03",
    settings: [{ key: "metric", type: "select", options: ["sleepHours", "recovery", "hrv", "strain", "rhr"], default: "recovery" }],
  },
  { id: "correlations", category: "advanced", requires: ["recovery", "hrv", "rhr", "sleepHours", "strain"], sizes: ["M", "L"], defaultSize: "L", viz: ["list"], defaultViz: "list", period: true, composite: true, from: "03" },
  { id: "period-compare", category: "advanced", requires: "none", sizes: ["M", "L", "XL"], defaultSize: "L", viz: ["table"], defaultViz: "table", period: true, from: "05" },
  // Estilo de vida
  { id: "huella-timeline", category: "lifestyle", requires: ["recovery"], sizes: ["XL"], defaultSize: "XL", viz: ["strip"], defaultViz: "strip", period: false, from: "06" },
  { id: "trips-impact", category: "lifestyle", requires: "journal", sizes: ["M", "L"], defaultSize: "M", viz: ["list"], defaultViz: "list", period: false, from: "06" },
  { id: "lifestyle-factors", category: "lifestyle", requires: "journal", sizes: ["M", "L"], defaultSize: "M", viz: ["list"], defaultViz: "list", period: true, composite: true, from: "03" },
  { id: "journal-quick", category: "lifestyle", requires: "none", sizes: ["S", "M"], defaultSize: "M", viz: ["form"], defaultViz: "form", period: false },
  { id: "goals", category: "lifestyle", requires: ["sleepHours", "recovery"], sizes: ["M", "L"], defaultSize: "M", viz: ["bars"], defaultViz: "bars", period: false },
  // Insights
  { id: "insights", category: "insights", requires: "none", sizes: ["M", "L", "XL"], defaultSize: "L", viz: ["list"], defaultViz: "list", period: true, composite: true, from: "01" },
];

export const META = new Map(CATALOG.map((m) => [m.id, m]));
export const PERIODS: PeriodPreset[] = ["7d", "30d", "90d", "365d", "mtd", "ytd"];
