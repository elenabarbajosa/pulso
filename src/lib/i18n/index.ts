import type { Locale } from "../types";
import { es } from "./es";
import { en } from "./en";

export const DICTS: Record<Locale, Record<string, string>> = { es, en };

export type TFn = (key: string, params?: Record<string, string | number>) => string;

export function translate(locale: Locale, key: string, params?: Record<string, string | number>): string {
  const s = DICTS[locale][key] ?? DICTS.es[key] ?? key;
  return params ? s.replace(/\{(\w+)\}/g, (_, k) => (params[k] != null ? String(params[k]) : `{${k}}`)) : s;
}

export const makeT = (locale: Locale): TFn => (key, params) => translate(locale, key, params);

/** Nombre legible de un deporte (WHOOP devuelve texto libre en inglés). */
export function sportLabel(t: TFn, sport: string): string {
  const k = `sport.${sport}`;
  const v = t(k);
  if (v !== k) return v;
  return sport.replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase());
}
