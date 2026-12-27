import type { Goals, PeriodPreset, Prefs, SizeId, TemplateId, ViewDef, WidgetItem } from "../types";
import { META } from "./catalog";

type Row = [widget: string, size: SizeId, viz?: string, period?: PeriodPreset];

export const DEFAULT_VIEW_IDS = ["my-day", "my-health", "my-performance", "my-travel", "monthly"] as const;

const LAYOUTS: Record<TemplateId, Record<(typeof DEFAULT_VIEW_IDS)[number], Row[]>> = {
  // Plantilla A · Visual (inspirada en 02): anillos, gráficos y resumen diario
  visual: {
    "my-day": [["daily-summary", "W"], ["hrv", "S", "value"], ["rhr", "S", "value"], ["sleep-duration", "S", "value"], ["strain", "S", "value"], ["recovery", "M", "line"], ["sleep-stages", "M"], ["insights", "L"], ["workouts", "M"], ["journal-quick", "M"]],
    "my-health": [["recovery", "S", "ring"], ["sleep-quality", "S", "ring"], ["hrv", "M", "band"], ["spo2", "S", "value"], ["skin-temp", "S", "value"], ["resp", "S", "value"], ["rhr", "M", "band"], ["health-monitor", "XL"], ["recovery-calendar", "XL"]],
    "my-performance": [["strain", "M", "bar"], ["strain-recovery", "M"], ["weekday-pattern", "M"], ["workouts", "M", "bysport"], ["period-compare", "L"], ["goals", "M"], ["recovery", "M", "bar"]],
    "my-travel": [["huella-timeline", "XL"], ["trips-impact", "M"], ["lifestyle-factors", "M"], ["recovery", "M", "line", "365d"], ["hrv", "M", "band", "365d"], ["journal-quick", "M"]],
    monthly: [["kpi-strip", "W", undefined, "30d"], ["recovery", "M", "bar", "30d"], ["sleep-duration", "M", "bar", "30d"], ["recovery-calendar", "XL"], ["correlations", "L"], ["insights", "L"]],
  },
  // Plantilla B · Ejecutiva (05A/05B/05C): modular, compacta, comparativas
  executive: {
    "my-day": [["kpi-strip", "W"], ["recovery", "M", "line"], ["hrv", "M", "band"], ["sleep-duration", "M", "bar"], ["strain", "M", "bar"], ["health-monitor", "L"], ["insights", "L"]],
    "my-health": [["health-monitor", "XL"], ["hrv", "L", "band"], ["rhr", "M", "band"], ["spo2", "S", "value"], ["skin-temp", "S", "value"], ["resp", "S", "value"], ["sleep-quality", "S", "value"], ["recovery-calendar", "XL"]],
    "my-performance": [["kpi-strip", "W"], ["strain-recovery", "L"], ["weekday-pattern", "M"], ["correlations", "M"], ["period-compare", "XL"], ["goals", "M"]],
    "my-travel": [["trips-impact", "M"], ["lifestyle-factors", "M"], ["huella-timeline", "XL"], ["hrv", "M", "band", "365d"], ["recovery", "M", "line", "365d"]],
    monthly: [["period-compare", "XL"], ["kpi-strip", "W", undefined, "30d"], ["recovery-calendar", "XL"], ["insights", "L"], ["correlations", "L"]],
  },
  // Plantilla C · Huella (06): radar + línea de vida
  huella: {
    "my-day": [["huella-radar", "L"], ["recovery", "S", "ring"], ["sleep-quality", "S", "ring"], ["hrv", "S", "value"], ["rhr", "S", "value"], ["huella-timeline", "XL"], ["insights", "L"], ["sleep-stages", "M"], ["workouts", "M"]],
    "my-health": [["huella-radar", "L"], ["health-monitor", "L"], ["huella-timeline", "XL"], ["hrv", "M", "band"], ["resp", "S", "value"], ["spo2", "S", "value"]],
    "my-performance": [["huella-radar", "L"], ["strain-recovery", "L"], ["huella-timeline", "XL"], ["weekday-pattern", "M"], ["period-compare", "M"]],
    "my-travel": [["huella-timeline", "XL"], ["trips-impact", "L"], ["lifestyle-factors", "L"], ["journal-quick", "M"], ["huella-radar", "L"]],
    monthly: [["huella-radar", "L"], ["period-compare", "L"], ["huella-timeline", "XL"], ["recovery-calendar", "XL"], ["insights", "L"]],
  },
};

export const VIEW_PERIOD: Record<(typeof DEFAULT_VIEW_IDS)[number], PeriodPreset> = {
  "my-day": "30d",
  "my-health": "30d",
  "my-performance": "90d",
  "my-travel": "365d",
  monthly: "30d",
};

export function itemsFor(viewId: string, rows: Row[]): WidgetItem[] {
  return rows
    .filter(([w]) => META.has(w))
    .map(([widget, size, viz, period], i) => ({
      id: `${viewId}:${widget}:${i}`,
      widget,
      size,
      ...(viz ? { viz } : {}),
      ...(period ? { period } : {}),
    }));
}

export function defaultView(id: (typeof DEFAULT_VIEW_IDS)[number], template: TemplateId): ViewDef {
  return {
    id,
    name: id,
    nameKey: `view.${id}`,
    builtin: true,
    touched: false,
    period: VIEW_PERIOD[id],
    desktop: itemsFor(id, LAYOUTS[template][id]),
    mobile: null,
  };
}

export const defaultViews = (template: TemplateId): ViewDef[] => DEFAULT_VIEW_IDS.map((id) => defaultView(id, template));

/**
 * Cambiar de plantilla NO borra nada: las vistas modificadas por el usuario se conservan tal cual;
 * solo las vistas sin tocar se regeneran con el diseño por defecto de la nueva plantilla.
 */
export function applyTemplateToViews(views: ViewDef[], template: TemplateId): ViewDef[] {
  return views.map((v) => (v.builtin && !v.touched && (DEFAULT_VIEW_IDS as readonly string[]).includes(v.id) ? { ...defaultView(v.id as (typeof DEFAULT_VIEW_IDS)[number], template), period: v.period, custom: v.custom } : v));
}

/** Restaura las vistas integradas al diseño de la plantilla actual; las personalizadas se conservan. */
export function restoreBuiltins(views: ViewDef[], template: TemplateId): ViewDef[] {
  const custom = views.filter((v) => !v.builtin);
  return [...defaultViews(template), ...custom];
}

export const defaultGoals = (): Goals => ({ sleepHours: 7.5, weeklyWorkouts: 4, recoveryTarget: 67 });

export function defaultPrefs(partial: Partial<Prefs> = {}): Prefs {
  return {
    locale: "es",
    tz: "Europe/Madrid",
    theme: "system",
    template: "visual",
    density: "comfortable",
    defaultViewId: "my-day",
    mobileMode: "auto",
    onboarded: false,
    homeCity: "",
    metrics: ["recovery", "hrv", "rhr", "sleepHours", "strain"],
    displayName: "",
    ...partial,
  };
}
