import type { Insight } from "@/lib/analytics";
import type { Locale } from "@/lib/types";
import type { TFn } from "@/lib/i18n";
import { num, weekdayShort } from "@/lib/format";

/** Convierte un insight estructurado en texto localizado (plantillas deterministas, sin IA). */
export function renderInsight(i: Insight, t: TFn, locale: Locale): string {
  const p: Record<string, string | number> = { ...i.params };
  if (typeof p.metric === "string") { const lab = t(`m.${p.metric}`); p.metric = (lab.match(/[A-ZÁÉÍÓÚ]/g) ?? []).length >= 2 ? lab : lab.toLowerCase(); }
  if (typeof p.best === "number") p.best = weekdayShort(p.best, locale);
  if (typeof p.worst === "number") p.worst = weekdayShort(p.worst, locale);
  for (const k of ["cur", "base", "perWeek", "spread", "z"]) if (typeof p[k] === "number") p[k] = num(p[k] as number, Number.isInteger(p[k]) ? 0 : 1, locale);
  if (typeof p.p === "string") p.p = p.p.replace(".", locale === "es" ? "," : ".");
  return t(i.key, p);
}
