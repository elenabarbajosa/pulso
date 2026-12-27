"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { EnrichedDay, MetricKey } from "@/lib/types";
import { METRICS, METRIC_KEYS, correlationPairs, daysIn, generateInsights, mean, series, snapshot, strainToNextRecovery, valid, weekdayMeans, baselineOf } from "@/lib/analytics";
import { dmy, hm, num, signed, weekdayShort, shortDate } from "@/lib/format";
import { sportLabel } from "@/lib/i18n";
import { weekday, addDays } from "@/lib/time";
import { useApp } from "../app-provider";
import { Empty } from "../ui";
import { Ring, Scatter2, Spark, axisProps } from "../charts/basic";
import { CalendarHeat, HuellaRadar } from "../charts/special";
import { WidgetShell, type WidgetProps } from "./shell";
import { StatusChip, colorFor, fmtMetric, METRIC_COLOR } from "./metric";
import { renderInsight } from "../insight-text";
import { useIsMobile, useIsNarrow } from "@/hooks/media-query";

const win = (days: EnrichedDay[], from: string, to: string) => daysIn(days, { from, to });
const minmaxRadar = (cap: number) => (typeof window !== "undefined" ? Math.min(cap, Math.max(220, window.innerWidth - 56)) : cap);

// ───────── Resumen del día (anillos) ─────────
export function DailySummary({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const isMobile = useIsMobile();
  const isNarrow = useIsNarrow();
  const upTo = days.filter((d) => d.date <= p.range.to);
  const last = [...upTo].reverse().find((d) => d.recovery != null || d.sleepPerf != null || d.strain != null);
  if (!last) return <WidgetShell meta={p.meta}><Empty text={t("common.noDataPeriod")} hint={t("common.noDataHint")} /></WidgetShell>;
  const compact = p.size === "M" && !isMobile;
  const ringSize = isNarrow ? 64 : isMobile ? 72 : compact ? 92 : 120;
  const ringStroke = isMobile ? 9 : 12;
  const overlayInset = isNarrow ? 9 : isMobile ? 10 : compact ? 12 : 16;
  const showMetrics = !compact;
  return (
    <WidgetShell meta={p.meta} right={<span className="muted num widget-header-meta" style={{ fontSize: 12 }}>{dmy(last.date)}</span>}>
      <div className="daily-summary" style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "space-around", gap: 16, flexWrap: "wrap", minHeight: 0 }}>
        <div className="daily-summary-rings" style={isMobile ? undefined : { display: "contents" }}>
          {[
            { v: last.recovery, c: colorFor(last.recovery), l: t("m.recovery"), sub: "%" },
            { v: last.sleepPerf, c: "var(--c2)", l: t("m.sleepPerf"), sub: "%" },
            { v: last.strain == null ? null : (last.strain / 21) * 100, c: "var(--c3)", l: t("m.strain"), sub: "", raw: last.strain },
          ].map((r) => (
            <div key={r.l} style={{ display: "grid", justifyItems: "center", gap: 4, minWidth: 0, maxWidth: "100%" }}>
              <div style={{ position: "relative" }}>
                <Ring value={r.v} color={r.c} size={ringSize} stroke={ringStroke} label={r.l} sub={r.sub} />
                {r.raw !== undefined && (
                  <div style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", textAlign: "center", background: "var(--surface)", borderRadius: 999, margin: overlayInset }}>
                    <div className="big" style={{ fontSize: isMobile ? 20 : compact ? 24 : 32 }}>{num(r.raw, 1, locale)}</div>
                    <div className="muted" style={{ fontSize: 10 }}>/ 21</div>
                  </div>
                )}
              </div>
              <span className="tile-title daily-ring-label">{r.l}</span>
            </div>
          ))}
        </div>
        {showMetrics && (
          <div className="daily-summary-metrics" style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "minmax(0, 1fr)", gap: 8, minWidth: isMobile ? 0 : 170 }}>
            <Line l={t("m.hrv")} v={`${num(last.hrv, 0, locale)}\u00a0ms`} />
            <Line l={t("m.rhr")} v={`${num(last.rhr, 0, locale)}\u00a0lpm`} />
            <Line l={t("m.sleepHours")} v={hm(last.sleepHours)} duration />
            <Line l={t("m.resp")} v={`${num(last.resp, 1, locale)}\u00a0rpm`} />
          </div>
        )}
      </div>
    </WidgetShell>
  );
}
const Line = ({ l, v, duration }: { l: string; v: string; duration?: boolean }) => (
  <div className={`daily-metric${duration ? " num-duration" : ""}`} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, minWidth: 0 }}><span className="muted" style={{ minWidth: 0 }}>{l}</span><b className="num hm" style={{ flex: "none" }}>{v}</b></div>
);

// ───────── Banda de KPI (ejecutiva) ─────────
export function KpiStrip({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const isMobile = useIsMobile();
  const upTo = days.filter((d) => d.date <= p.range.to);
  const cur = win(days, p.range.from, p.range.to);
  const prev = win(days, p.prevRange.from, p.prevRange.to);
  const keys: MetricKey[] = ["recovery", "hrv", "rhr", "sleepHours", "strain"];
  if (!cur.length || !valid(series(cur, "recovery")).length) return <WidgetShell meta={p.meta}><Empty text={t("common.noDataPeriod")} hint={t("common.noDataHint")} /></WidgetShell>;
  return (
    <WidgetShell meta={p.meta}>
      <div className="kpi-strip-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14, height: "100%", alignItems: "stretch", minHeight: 0, overflow: "auto" }}>
        {keys.map((k) => {
          const snap = snapshot(upTo, k);
          const m = mean(series(cur, k));
          const pm = mean(series(prev, k));
          const diff = m != null && pm != null ? m - pm : null;
          const unit = k === "sleepHours" ? "" : METRICS[k].unit;
          return (
            <div key={k} className="kpi-strip-item" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 3, alignContent: "start", paddingInline: 4, borderLeft: "2px solid var(--border)", paddingLeft: 12, minWidth: 0 }}>
              <span className="tile-title" style={{ whiteSpace: "normal", lineHeight: 1.25 }}>{t(`m.${k}`)}</span>
              <span className="big kpi-val hm" style={{ fontSize: isMobile ? 22 : 28, color: k === "recovery" ? colorFor(snap.value) : undefined }}>{fmtMetric(k, snap.value, locale)}{unit ? <span className="muted" style={{ fontSize: 12, marginLeft: 4, fontWeight: 400 }}>{unit}</span> : null}</span>
              <StatusChip snap={snap} />
              <span className="muted num kpi-compare" style={{ fontSize: 12 }}>{t("common.avgPeriod")} {fmtMetric(k, m, locale)}{!isMobile && diff != null ? ` · ${signed(diff, METRICS[k].decimals, locale)} ${t("common.vsPrev")}` : diff != null ? ` · ${signed(diff, METRICS[k].decimals, locale)}` : ""}</span>
              <div className="kpi-spark"><Spark values={series(cur, k).slice(-40)} color={METRIC_COLOR[k]} height={22} /></div>
            </div>
          );
        })}
      </div>
    </WidgetShell>
  );
}

// ───────── Huella (radar) ─────────
export function HuellaRadarWidget({ p }: { p: WidgetProps }) {
  const { days, t } = useApp();
  const isMobile = useIsMobile();
  const upTo = days.filter((d) => d.date <= p.range.to);
  const enough = upTo.length >= 30;
  const radarSize = p.size === "XL" ? (isMobile ? minmaxRadar(300) : 420) : isMobile ? minmaxRadar(260) : 320;
  return (
    <WidgetShell meta={p.meta}>
      {!enough ? (
        <Empty text={t("huella.needMore")} hint={t("common.noDataHint")} />
      ) : (
        <div style={{ height: "100%", display: "grid", gridTemplateRows: "1fr auto", gap: 6 }}>
          <div style={{ minHeight: 0, display: "grid", placeItems: "center" }}><HuellaRadar days={upTo} size={radarSize} /></div>
          <div className="muted" style={{ fontSize: 12, display: "flex", gap: 14, flexWrap: "wrap", justifyContent: "center" }}>
            <span><span style={{ display: "inline-block", width: 14, height: 3, background: "var(--c1)", verticalAlign: "middle", marginRight: 6 }} />{t("huella.today")}</span>
            <span><span style={{ display: "inline-block", width: 14, borderTop: "2px dashed var(--muted)", verticalAlign: "middle", marginRight: 6 }} />{t("huella.base30")}</span>
          </div>
        </div>
      )}
    </WidgetShell>
  );
}

// ───────── Patrón por día de la semana ─────────
export function WeekdayPattern({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const metric = p.setting<string>("metric", "recovery") as MetricKey;
  const m = METRICS[metric];
  const cur = win(days, p.range.from, p.range.to);
  const wm = weekdayMeans(cur.map((d) => d.date), series(cur, metric), weekday, 3);
  const data = wm.map((w, i) => ({ name: weekdayShort(i, locale), v: w.mean, n: w.n }));
  const vals = valid(data.map((d) => d.v));
  if (vals.length < 5) return <WidgetShell meta={p.meta}><Empty text={t("common.notEnough")} hint={t("common.noDataHint")} /></WidgetShell>;
  const mx = Math.max(...vals);
  const mn = Math.min(...vals);
  return (
    <WidgetShell meta={p.meta} right={<span className="chip">{t(`m.${metric}`)}</span>}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
          <XAxis dataKey="name" {...axisProps} />
          <YAxis {...axisProps} width={34} domain={m.domain ?? [Math.floor(mn * 0.9), "auto"]} />
          <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }} formatter={(v) => [`${num(typeof v === "number" ? v : null, m.decimals, locale)} ${m.unit}`, ""]} separator="" />
          <Bar dataKey="v" radius={[4, 4, 0, 0]} isAnimationActive={false} maxBarSize={38}>
            {data.map((d, i) => <Cell key={i} fill={d.v === mx ? "var(--ok)" : d.v === mn ? "var(--warn)" : "var(--c2)"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </WidgetShell>
  );
}

// ───────── Correlaciones ─────────
export function Correlations({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const cur = win(days, p.range.from, p.range.to);
  const rows = useMemo(() => {
    const keys: MetricKey[] = ["recovery", "hrv", "rhr", "sleepHours", "strain", "sleepPerf"];
    const pairs = correlationPairs(cur, keys).filter((c) => c.corr);
    const extra = strainToNextRecovery(cur);
    const items = pairs.map((c) => ({ id: `${c.a}-${c.b}`, label: `${t(`m.${c.a}`)} ↔ ${t(`m.${c.b}`)}`, ...c.corr! }));
    if (extra) items.push({ id: "strain-next", label: t("corr.strainNext"), ...extra });
    return items.sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).slice(0, p.size === "L" ? 10 : 5);
  }, [cur, t, p.size]);
  if (!rows.length) return <WidgetShell meta={p.meta}><Empty text={t("common.notEnough")} hint={t("corr.need")} /></WidgetShell>;
  return (
    <WidgetShell meta={p.meta}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 9, overflow: "auto", height: "100%", alignContent: "start" }}>
        {rows.map((r) => (
          <div key={r.id} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 3 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, gap: 8 }}>
              <span>{r.label}</span>
              <span className="num"><b>{num(r.r, 2, locale)}</b> <span className="muted">· n={r.n}{r.p < 0.001 ? " · p<0,001" : ` · p=${num(r.p, 3, locale)}`}</span></span>
            </div>
            <div style={{ position: "relative", height: 6, background: "var(--surface2)", borderRadius: 4 }} aria-hidden>
              <div style={{ position: "absolute", left: "50%", width: `${Math.abs(r.r) * 50}%`, transform: r.r < 0 ? "translateX(-100%)" : undefined, top: 0, bottom: 0, background: r.p < 0.05 ? (r.r > 0 ? "var(--c2)" : "var(--c3)") : "var(--muted)", opacity: r.p < 0.05 ? 1 : 0.4, borderRadius: 4 }} />
            </div>
          </div>
        ))}
        <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>{t("corr.note")}</p>
      </div>
    </WidgetShell>
  );
}

// ───────── Comparativa de periodos ─────────
export function PeriodCompare({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const cur = win(days, p.range.from, p.range.to);
  const prev = win(days, p.prevRange.from, p.prevRange.to);
  const keys: MetricKey[] = ["recovery", "hrv", "rhr", "spo2", "resp", "sleepHours", "sleepPerf", "sleepCons", "strain", "kcal"];
  const rows = keys.map((k) => {
    const a = mean(series(cur, k));
    const b = mean(series(prev, k));
    return { k, a, b, diff: a != null && b != null ? a - b : null, pct: a != null && b != null && b !== 0 ? ((a - b) / Math.abs(b)) * 100 : null, n: valid(series(cur, k)).length, nPrev: valid(series(prev, k)).length };
  });
  if (rows.every((r) => r.a == null)) return <WidgetShell meta={p.meta}><Empty text={t("common.noDataPeriod")} hint={t("common.noDataHint")} /></WidgetShell>;
  return (
    <WidgetShell meta={p.meta} right={<span className="muted widget-header-meta" style={{ fontSize: 12 }}>{shortDate(p.range.from, locale)}–{shortDate(p.range.to, locale)} {t("common.vs")} {shortDate(p.prevRange.from, locale)}–{shortDate(p.prevRange.to, locale)}</span>}>
      <div className="table-wrap" style={{ height: "100%", overflow: "auto" }}>
        <table className="t">
          <thead><tr><th>{t("common.metric")}</th><th className="r">{t("common.current")}</th><th className="r">{t("common.previous")}</th><th className="r">Δ</th><th className="r">Δ %</th><th className="r">n</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k}>
                <td>{t(`m.${r.k}`)} <span className="muted" style={{ fontSize: 11 }}>{METRICS[r.k].unit}</span></td>
                <td className="r"><b>{fmtMetric(r.k, r.a, locale)}</b></td>
                <td className="r muted">{fmtMetric(r.k, r.b, locale)}</td>
                <td className="r">{r.diff == null ? "—" : signed(r.diff, METRICS[r.k].decimals, locale)}</td>
                <td className="r">{r.pct == null ? "—" : `${signed(r.pct, 1, locale)} %`}</td>
                <td className="r muted">{r.n}/{r.nPrev}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </WidgetShell>
  );
}

// ───────── Monitor de salud ─────────
export function HealthMonitor({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const upTo = days.filter((d) => d.date <= p.range.to);
  const keys: MetricKey[] = ["hrv", "rhr", "spo2", "skinTemp", "resp", "sleepHours"];
  const rows = keys.map((k) => ({ k, snap: snapshot(upTo, k), spark: series(upTo.slice(-30), k) }));
  if (rows.every((r) => r.snap.value == null)) return <WidgetShell meta={p.meta}><Empty text={t("common.noDataPeriod")} hint={t("common.noDataHint")} /></WidgetShell>;
  return (
    <WidgetShell meta={p.meta}>
      <div style={{ height: "100%", display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="table-wrap" style={{ flex: 1, overflow: "auto" }}>
          <table className="t">
            <thead><tr><th>{t("common.metric")}</th><th className="r">{t("common.today")}</th><th className="r">{t("common.baseline")}</th><th className="r">z</th><th>{t("common.status")}</th><th style={{ width: 90 }}>30 d</th></tr></thead>
            <tbody>
              {rows.map(({ k, snap, spark }) => (
                <tr key={k}>
                  <td>{t(`m.${k}`)} <span className="chip" style={{ fontSize: 10, padding: "0 6px" }}>{t(`origin.${METRICS[k].origin}`)}</span></td>
                  <td className="r"><b>{fmtMetric(k, snap.value, locale)}</b> <span className="muted" style={{ fontSize: 11 }}>{METRICS[k].unit}</span></td>
                  <td className="r muted">{snap.baseline ? `${num(snap.baseline.lo, METRICS[k].decimals, locale)}–${num(snap.baseline.hi, METRICS[k].decimals, locale)}` : "—"}</td>
                  <td className="r">{snap.z == null ? "—" : signed(snap.z, 1, locale)}</td>
                  <td><StatusChip snap={snap} /></td>
                  <td><Spark values={spark} color={METRIC_COLOR[k]} height={20} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ fontSize: 12 }}>{t("health.note")}</p>
      </div>
    </WidgetShell>
  );
}

// ───────── Fases del sueño ─────────
export function SleepStages({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const cur = win(days, p.range.from, p.range.to).filter((d) => d.deepH != null);
  if (cur.length < 2) return <WidgetShell meta={p.meta}><Empty text={t("common.noDataPeriod")} hint={t("common.noDataHint")} /></WidgetShell>;
  const weekly = cur.length > 45;
  const rows: { name: string; deep: number | null; rem: number | null; light: number | null; awake: number | null }[] = [];
  if (weekly) {
    for (let i = 0; i < cur.length; i += 7) {
      const ch = cur.slice(i, i + 7);
      rows.push({ name: shortDate(ch[0].date, locale), deep: mean(ch.map((d) => d.deepH)), rem: mean(ch.map((d) => d.remH)), light: mean(ch.map((d) => d.lightH)), awake: mean(ch.map((d) => d.awakeH)) });
    }
  } else rows.push(...cur.map((d) => ({ name: shortDate(d.date, locale), deep: d.deepH, rem: d.remH, light: d.lightH, awake: d.awakeH })));
  const avg = { deep: mean(cur.map((d) => d.deepH)) ?? 0, rem: mean(cur.map((d) => d.remH)) ?? 0, light: mean(cur.map((d) => d.lightH)) ?? 0, awake: mean(cur.map((d) => d.awakeH)) ?? 0 };
  const total = avg.deep + avg.rem + avg.light + avg.awake || 1;
  const parts: { k: keyof typeof avg; c: string }[] = [{ k: "deep", c: "var(--c2)" }, { k: "rem", c: "var(--c4)" }, { k: "light", c: "var(--c3)" }, { k: "awake", c: "var(--muted)" }];
  if (p.viz === "share") {
    return (
      <WidgetShell meta={p.meta}>
        <div style={{ height: "100%", display: "grid", alignContent: "center", gap: 14 }}>
          <div style={{ display: "flex", height: 28, borderRadius: 8, overflow: "hidden" }} role="img" aria-label={t("w.sleep-stages.name")}>
            {parts.map((x) => <div key={x.k} style={{ width: `${(avg[x.k] / total) * 100}%`, background: x.c }} title={`${t(`stage.${x.k}`)} ${num((avg[x.k] / total) * 100, 0, locale)} %`} />)}
          </div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            {parts.map((x) => <span key={x.k} style={{ fontSize: 13 }}><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: x.c, marginRight: 6 }} />{t(`stage.${x.k}`)} <b className="num">{hm(avg[x.k])}</b> <span className="muted">({num((avg[x.k] / total) * 100, 0, locale)} %)</span></span>)}
          </div>
        </div>
      </WidgetShell>
    );
  }
  return (
    <WidgetShell meta={p.meta} right={weekly ? <span className="chip">{t("common.weeklyAvg")}</span> : undefined}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
          <XAxis dataKey="name" {...axisProps} interval={Math.max(0, Math.floor(rows.length / 6) - 1)} />
          <YAxis {...axisProps} width={30} />
          <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }} formatter={(v, n) => [hm(typeof v === "number" ? v : null), t(`stage.${String(n)}`)]} />
          <Legend formatter={(v) => t(`stage.${String(v)}`)} wrapperStyle={{ fontSize: 12 }} />
          {parts.map((x) => <Bar key={x.k} dataKey={x.k} stackId="s" fill={x.c} isAnimationActive={false} maxBarSize={22} />)}
        </BarChart>
      </ResponsiveContainer>
    </WidgetShell>
  );
}

// ───────── Entrenamientos ─────────
export function Workouts({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const cur = win(days, p.range.from, p.range.to);
  const ws = cur.flatMap((d) => d.workouts.map((w) => ({ ...w, date: d.date })));
  if (!ws.length) return <WidgetShell meta={p.meta}><Empty text={t("workouts.none")} hint={t("common.noDataHint")} /></WidgetShell>;
  if (p.viz === "bysport") {
    const by = new Map<string, { n: number; min: number }>();
    ws.forEach((w) => by.set(w.sport, { n: (by.get(w.sport)?.n ?? 0) + 1, min: (by.get(w.sport)?.min ?? 0) + w.minutes }));
    const rows = [...by.entries()].sort((a, b) => b[1].min - a[1].min);
    const mx = rows[0][1].min;
    return (
      <WidgetShell meta={p.meta}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10, overflow: "auto", height: "100%", alignContent: "start" }}>
          {rows.slice(0, 7).map(([s, v]) => (
            <div key={s} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 3 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span>{sportLabel(t, s)}</span><span className="num muted">{v.n} · {hm(v.min / 60)}</span></div>
              <div style={{ height: 8, background: "var(--surface2)", borderRadius: 4 }}><div style={{ height: 8, width: `${(v.min / mx) * 100}%`, background: "var(--c1)", borderRadius: 4 }} /></div>
            </div>
          ))}
        </div>
      </WidgetShell>
    );
  }
  const list = [...ws].reverse().slice(0, p.size === "L" ? 12 : 6);
  return (
    <WidgetShell meta={p.meta} right={<span className="chip">{ws.length}</span>}>
      <div className="table-wrap" style={{ overflow: "auto", height: "100%" }}>
        <table className="t">
          <thead><tr><th>{t("common.date")}</th><th>{t("common.sport")}</th><th className="r">{t("common.minutes")}</th><th className="r">{t("m.strain")}</th><th className="r">FC</th></tr></thead>
          <tbody>
            {list.map((w) => (
              <tr key={w.id}><td className="num">{dmy(w.date).slice(0, 5)}</td><td>{sportLabel(t, w.sport)}</td><td className="r">{w.minutes}</td><td className="r">{num(w.strain, 1, locale)}</td><td className="r">{w.avgHr ?? "—"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </WidgetShell>
  );
}

// ───────── Strain de hoy vs recuperación de mañana ─────────
export function StrainRecovery({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const cur = win(days, p.range.from, addDays(p.range.to, 1));
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < cur.length - 1; i++) if (cur[i].strain != null && cur[i + 1].recovery != null && cur[i].date <= p.range.to) pts.push({ x: cur[i].strain as number, y: cur[i + 1].recovery as number });
  const c = strainToNextRecovery(cur.filter((d) => d.date <= addDays(p.range.to, 1)));
  if (pts.length < 8) return <WidgetShell meta={p.meta}><Empty text={t("common.notEnough")} hint={t("common.noDataHint")} /></WidgetShell>;
  return (
    <WidgetShell meta={p.meta} right={c ? <span className="chip num">r = {num(c.r, 2, locale)} · n = {c.n}</span> : undefined}>
      <Scatter2 pts={pts} xLabel={t("scatter.x")} yLabel={t("scatter.y")} />
    </WidgetShell>
  );
}

// ───────── Calendario de recuperación ─────────
export function RecoveryCalendar({ p }: { p: WidgetProps }) {
  const { days, today, t } = useApp();
  const upTo = days.filter((d) => d.date <= p.range.to);
  return (
    <WidgetShell meta={p.meta}>
      <div style={{ height: "100%", display: "grid", alignContent: "space-between", gap: 10 }}>
        <CalendarHeat days={upTo} today={p.range.to > today ? today : p.range.to} />
        <div className="muted" style={{ fontSize: 12, display: "flex", gap: 14, flexWrap: "wrap" }}>
          <span><i style={{ display: "inline-block", width: 10, height: 10, background: "var(--ok)", borderRadius: 3, marginRight: 6 }} />≥ 67</span>
          <span><i style={{ display: "inline-block", width: 10, height: 10, background: "var(--warn)", borderRadius: 3, marginRight: 6 }} />34–66</span>
          <span><i style={{ display: "inline-block", width: 10, height: 10, background: "var(--bad)", borderRadius: 3, marginRight: 6 }} />&lt; 34</span>
          <span><i style={{ display: "inline-block", width: 10, height: 10, background: "var(--surface2)", borderRadius: 3, marginRight: 6 }} />{t("common.noData")}</span>
        </div>
      </div>
    </WidgetShell>
  );
}

// ───────── Insights ─────────
export function Insights({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const items = useMemo(() => generateInsights(days.filter((d) => d.date <= p.range.to), p.range), [days, p.range]);
  const toneColor = { good: "var(--ok)", watch: "var(--warn)", info: "var(--c2)" } as const;
  if (!items.length) return <WidgetShell meta={p.meta}><Empty text={t("ins.none")} hint={t("ins.noneHint")} /></WidgetShell>;
  return (
    <WidgetShell meta={p.meta}>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12, overflow: "auto", height: "100%", alignContent: "start" }}>
        {items.map((i) => (
          <li key={i.id} style={{ display: "grid", gridTemplateColumns: "10px 1fr", gap: 10, fontSize: 14, lineHeight: 1.45 }}>
            <span aria-hidden style={{ width: 8, height: 8, borderRadius: 99, background: toneColor[i.tone], marginTop: 7 }} />
            <span>
              {renderInsight(i, t, locale)}
              {i.caveat && <span className="muted" style={{ display: "block", fontSize: 12 }}>{t(`ins.caveat.${i.caveat}`)}</span>}
            </span>
          </li>
        ))}
      </ul>
    </WidgetShell>
  );
}

