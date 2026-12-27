"use client";

import { useMemo } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { EnrichedDay, MetricKey } from "@/lib/types";
import { METRICS, series, snapshot, comparePeriods, daysIn, mean, valid, type MetricSnapshot } from "@/lib/analytics";
import { hm, num, signed } from "@/lib/format";
import { addDays } from "@/lib/time";
import { useApp } from "../app-provider";
import { Empty } from "../ui";
import { Ring, SeriesChart, Spark } from "../charts/basic";
import { WidgetShell, type WidgetProps } from "./shell";
import { useIsMobile, useIsNarrow } from "@/hooks/media-query";

export const METRIC_COLOR: Record<string, string> = {
  recovery: "var(--c1)", hrv: "var(--c2)", rhr: "var(--c3)", spo2: "var(--c2)", skinTemp: "var(--c3)", resp: "var(--c4)", sleepHours: "var(--c2)", sleepPerf: "var(--c2)", strain: "var(--c3)", kcal: "var(--c3)",
};

export const fmtMetric = (k: MetricKey, v: number | null, locale: "es" | "en") =>
  k === "sleepHours" || k === "deepH" || k === "remH" ? (locale === "es" ? hm(v) : hm(v)) : num(v, METRICS[k].decimals, locale);

/** Chip "dentro / fuera de tu rango personal". Color = relación con TU línea base, no subida/bajada. */
export function StatusChip({ snap }: { snap: MetricSnapshot }) {
  const { t } = useApp();
  if (!snap.status || snap.z == null) return <span className="chip">{t("status.calibrating")}</span>;
  const good = METRICS[snap.key].good;
  const favorable = good === "none" ? null : (snap.z > 0) === (good === "up");
  if (snap.status === "within") return <span className="chip chip-ok">{t("status.within")}</span>;
  const dir = snap.z > 0 ? t("status.above") : t("status.below");
  const cls = favorable === true ? "chip-ok" : snap.status === "outside" && favorable === false ? "chip-bad" : "chip-warn";
  return <span className={`chip ${cls}`}>{dir}</span>;
}

export function DeltaBadge({ diff, pct, unit, decimals }: { diff: number | null; pct: number | null; unit: string; decimals: number; goodUp?: boolean | null }) {
  const { locale, t } = useApp();
  if (diff == null) return <span className="muted" style={{ fontSize: 12 }}>{t("common.noPrev")}</span>;
  const Icon = Math.abs(diff) < 1e-9 ? Minus : diff > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="num muted" style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 3 }}>
      <Icon size={14} />
      {signed(diff, decimals, locale)} {unit}
      {pct != null && ` (${signed(pct, 0, locale)} %)`}
    </span>
  );
}

export function dayWindow(days: EnrichedDay[], from: string, to: string) {
  return daysIn(days, { from, to });
}

export function MetricWidget({ metric, p }: { metric: MetricKey; p: WidgetProps }) {
  const { days, t, locale, goals } = useApp();
  const isMobile = useIsMobile();
  const isNarrow = useIsNarrow();
  const m = METRICS[metric];
  const color = METRIC_COLOR[metric] ?? "var(--c1)";
  const upTo = useMemo(() => days.filter((d) => d.date <= p.range.to), [days, p.range.to]);
  const cur = useMemo(() => dayWindow(days, p.range.from, p.range.to), [days, p.range]);
  const prev = useMemo(() => dayWindow(days, p.prevRange.from, p.prevRange.to), [days, p.prevRange]);
  const s = series(cur, metric);
  const hasData = valid(s).length > 0;
  const snap = useMemo(() => snapshot(upTo, metric), [upTo, metric]);
  const cmp = comparePeriods(cur, prev, metric);
  const showBaseline = p.setting("baseline", true);
  const showTarget = p.setting("target", false);
  const target = metric === "sleepHours" && showTarget ? goals.sleepHours : metric === "recovery" ? null : null;
  const unit = m.unit;
  const latest = snap.value;
  const meanV = mean(s);
  const pts = cur.map((d) => ({ date: d.date, v: d[metric] ?? null }));
  const chartKind = p.viz === "bar" ? "bar" : p.viz === "band" ? "band" : "line";
  const goodUp = m.good === "none" ? null : m.good === "up";

  if (!hasData) {
    return (
      <WidgetShell meta={p.meta}>
        <Empty text={t("common.noDataPeriod")} hint={t("common.noDataHint")} />
      </WidgetShell>
    );
  }

  const valueBlock = (big: number) => (
    <div style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "nowrap" }}>
      <span className={`big${metric === "sleepHours" ? " hm" : ""}`} style={{ fontSize: big, color: metric === "recovery" ? colorFor(latest) : undefined }}>{fmtMetric(metric, latest, locale)}</span>
      {unit && metric !== "sleepHours" && <span className="muted" style={{ fontSize: Math.max(12, big * 0.3) }}>{unit}</span>}
    </div>
  );

  // Anillo
  if (p.viz === "ring") {
    const ringSize = p.size === "S" ? (isNarrow ? 80 : isMobile ? 88 : 104) : isMobile ? 112 : 140;
    return (
      <WidgetShell meta={p.meta}>
        <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: isMobile ? 10 : 16, flexWrap: "wrap", minHeight: 0 }}>
          <Ring value={latest} color={metric === "recovery" ? colorFor(latest) : color} size={ringSize} stroke={isMobile ? 9 : 12} label={t(`m.${metric}`)} sub={unit === "%" ? "%" : unit} />
          {p.size !== "S" && (
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6, minWidth: 0 }}>
              <StatusChip snap={snap} />
              <span className="muted" style={{ fontSize: isMobile ? 12 : 13, lineHeight: 1.35 }}>{t("common.avgPeriod")}: <b className="num hm">{fmtMetric(metric, meanV, locale)} {unit}</b></span>
              {snap.baseline && <span className="muted" style={{ fontSize: 13 }}>{t("common.baseline")}: <b className="num">{num(snap.baseline.lo, m.decimals, locale)}–{num(snap.baseline.hi, m.decimals, locale)}</b></span>}
            </div>
          )}
        </div>
        {p.size === "S" && <div style={{ display: "flex", justifyContent: "center", marginTop: -2 }}><StatusChip snap={snap} /></div>}
      </WidgetShell>
    );
  }

  // Valor + mini línea
  if (p.viz === "value") {
    const small = p.size === "S";
    const big = small ? (isMobile ? 32 : 38) : isMobile ? 42 : 52;
    return (
      <WidgetShell meta={p.meta}>
        <div style={{ height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 6, minHeight: 0 }}>
          <div>
            {valueBlock(big)}
            <div style={{ marginTop: 6, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <StatusChip snap={snap} />
              {!small && <DeltaBadge diff={cmp.diff} pct={cmp.pct} unit={unit} decimals={m.decimals} goodUp={goodUp} />}
            </div>
          </div>
          <div>
            <Spark values={s.slice(-60)} color={color} height={small ? 26 : 40} />
            {!small && snap.baseline && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{t("common.baseline")} {num(snap.baseline.lo, m.decimals, locale)}–{num(snap.baseline.hi, m.decimals, locale)} {unit}</div>}
          </div>
        </div>
      </WidgetShell>
    );
  }

  // Gráficos (línea, banda, barras)
  return (
    <WidgetShell meta={p.meta} right={<StatusChip snap={snap} />}>
      <div style={{ height: "100%", display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: isMobile ? "wrap" : "nowrap", minWidth: 0 }}>
          {valueBlock(p.size === "S" ? (isMobile ? 26 : 30) : isMobile ? 30 : 36)}
          <span className="muted" style={{ fontSize: 11, lineHeight: 1.35, minWidth: 0 }}>{t("common.avgPeriod")} <b className="num hm">{fmtMetric(metric, meanV, locale)}</b>{!isMobile && <> · <DeltaBadge diff={cmp.diff} pct={cmp.pct} unit={unit} decimals={m.decimals} goodUp={goodUp} /></>}</span>
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <SeriesChart data={pts} metric={metric} kind={chartKind} baseline={showBaseline ? snap.baseline : null} target={target} color={color} />
        </div>
      </div>
    </WidgetShell>
  );
}

export function colorFor(v: number | null) {
  if (v == null) return "var(--muted)";
  return v >= 67 ? "var(--ok)" : v >= 34 ? "var(--warn)" : "var(--bad)";
}

export const prevOf = (to: string, n: number) => addDays(to, -n);
