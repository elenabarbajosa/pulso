// Validación de entradas externas con Zod. Todo lo que llega al servidor pasa por aquí.
import { z } from "zod";
import { isValidTz } from "./time";

export const metricKey = z.enum([
  "recovery", "hrv", "rhr", "spo2", "skinTemp", "resp", "sleepHours", "sleepPerf", "sleepEff", "sleepCons", "deepH", "remH", "strain", "kcal",
]);

export const periodPreset = z.enum(["7d", "30d", "90d", "365d", "mtd", "ytd", "custom"]);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const widgetItem = z.object({
  id: z.string().min(1).max(64),
  widget: z.string().min(1).max(64),
  size: z.enum(["S", "M", "L", "W", "XL"]),
  viz: z.string().max(32).optional(),
  period: periodPreset.nullable().optional(),
  hidden: z.boolean().optional(),
  settings: z.record(z.string().max(32), z.union([z.string().max(64), z.number(), z.boolean()])).optional(),
});

export const viewDef = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(60),
  nameKey: z.string().max(40).optional(),
  builtin: z.boolean(),
  touched: z.boolean(),
  period: periodPreset,
  custom: z.object({ from: dateStr, to: dateStr }).optional(),
  desktop: z.array(widgetItem).max(60),
  mobile: z.array(widgetItem).max(60).nullable(),
});

export const viewsDoc = z.object({ views: z.array(viewDef).min(1).max(40) });

export const prefs = z.object({
  locale: z.enum(["es", "en"]),
  tz: z.string().refine(isValidTz, "Zona horaria no válida"),
  theme: z.enum(["light", "dark", "system"]),
  template: z.enum(["visual", "executive", "huella"]),
  density: z.enum(["comfortable", "compact"]),
  defaultViewId: z.string().max(64),
  mobileMode: z.enum(["auto", "custom"]),
  onboarded: z.boolean(),
  homeCity: z.string().max(60),
  metrics: z.array(metricKey).max(20),
  displayName: z.string().max(60),
});

export const goals = z.object({
  sleepHours: z.number().min(4).max(12),
  weeklyWorkouts: z.number().int().min(0).max(21),
  recoveryTarget: z.number().min(0).max(100),
});

export const journalEntry = z.object({
  date: dateStr,
  alcohol: z.boolean(),
  caffeine: z.number().int().min(0).max(20).nullable(),
  stress: z.number().int().min(1).max(5).nullable(),
  city: z.string().trim().max(60).nullable(),
  note: z.string().max(1000),
  tags: z.array(z.string().trim().max(24)).max(10),
});

export const rangeQuery = z.object({ from: dateStr, to: dateStr });

export const STATE_KEYS = { prefs, views: viewsDoc, goals } as const;
export type StateKey = keyof typeof STATE_KEYS;
