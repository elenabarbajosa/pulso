"use client";

import { useState, type ReactNode } from "react";
import type { PeriodPreset, SizeId, WidgetItem } from "@/lib/types";
import { META } from "@/lib/dashboard/catalog";
import { useApp } from "./app-provider";
import { PeriodPicker, type PeriodValue } from "./period-picker";
import { DashboardGrid } from "./dashboard/grid";
import { useIsMobile } from "@/hooks/media-query";

export type Row = [widget: string, size: SizeId, opts?: { viz?: string; settings?: WidgetItem["settings"]; period?: PeriodPreset }];

export const mk = (page: string, rows: Row[]): WidgetItem[] =>
  rows
    .filter(([w]) => META.has(w))
    .map(([widget, size, o], i) => ({ id: `${page}:${widget}:${i}`, widget, size, viz: o?.viz, settings: o?.settings, period: o?.period }));

/** Página de sección: composición fija de widgets (no editable) con selector de periodo propio. */
export function SectionPage({ page, titleKey, items, defaultPeriod = "30d", extra }: { page: string; titleKey: string; items: WidgetItem[]; defaultPeriod?: PeriodPreset; extra?: ReactNode }) {
  const { t } = useApp();
  const isMobile = useIsMobile();
  const [p, setP] = useState<PeriodValue>({ preset: defaultPeriod });
  return (
    <div className="page-shell" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="page-h1" style={{ fontSize: 28, fontWeight: 650, margin: 0 }}>{t(titleKey)}</h1>
          <p className="muted page-lead" style={{ margin: "4px 0 0", fontSize: 14, lineHeight: 1.45 }}>{t(`${titleKey}.desc`)}</p>
        </div>
        <div className="no-print" style={{ maxWidth: "100%", overflowX: "auto" }}><PeriodPicker value={p} onChange={setP} compact={isMobile} /></div>
      </div>
      <DashboardGrid items={items} view={{ preset: p.preset, custom: p.custom }} edit={false} />
      {extra}
      <span data-page={page} hidden />
    </div>
  );
}
