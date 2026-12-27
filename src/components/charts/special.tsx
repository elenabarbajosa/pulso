"use client";

import { useMemo, useState } from "react";
import type { EnrichedDay, MetricKey } from "@/lib/types";
import { radarAxes } from "@/lib/analytics/huella";
import { METRICS, recoveryBand } from "@/lib/analytics/metrics";
import { tripsOf } from "@/lib/analytics";
import { addDays, diffDays, weekday } from "@/lib/time";
import { dmy, hm, num, shortDate } from "@/lib/format";
import { useApp } from "../app-provider";
import { useIsMobile, useIsNarrow } from "@/hooks/media-query";
import { Seg } from "../ui";

const bandColor = (v: number | null) => {
  const b = recoveryBand(v);
  return b === "ok" ? "var(--ok)" : b === "warn" ? "var(--warn)" : b === "bad" ? "var(--bad)" : "var(--surface2)";
};

// ───────── Radar Huella ─────────
export function HuellaRadar({ days, size = 320 }: { days: EnrichedDay[]; size?: number }) {
  const { t, locale } = useApp();
  const axes = useMemo(() => radarAxes(days), [days]);
  const c = size / 2;
  const R = size / 2 - 52;
  const pt = (i: number, v: number) => {
    const a = (-90 + (360 / axes.length) * i) * (Math.PI / 180);
    return [c + Math.cos(a) * R * v, c + Math.sin(a) * R * v] as const;
  };
  const poly = (sel: (a: (typeof axes)[number]) => number | null) => axes.map((a, i) => pt(i, sel(a) ?? 0.18).join(",")).join(" ");
  const missing = axes.filter((a) => a.cur == null).length;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width="100%" height="100%" style={{ maxHeight: size + 20 }} role="img" aria-label={t("huella.aria")}>
      {[0.25, 0.5, 0.75, 1].map((g) => (
        <polygon key={g} points={axes.map((_, i) => pt(i, g).join(",")).join(" ")} fill="none" stroke="var(--border)" strokeWidth={1} opacity={0.9} />
      ))}
      {axes.map((a, i) => {
        const [x, y] = pt(i, 1.0);
        const [lx, ly] = pt(i, 1.2);
        const anchor = Math.abs(lx - c) < 8 ? "middle" : lx > c ? "start" : "end";
        return (
          <g key={a.key}>
            <line x1={c} y1={c} x2={x} y2={y} stroke="var(--border)" />
            <text x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle" fontSize={11.5} fill="var(--muted)" fontWeight={600}>
              {t(`huella.axis.${a.key}`)}
            </text>
            <text x={lx} y={ly + 14} textAnchor={anchor} dominantBaseline="middle" fontSize={11} fill="var(--text)" className="num">
              {a.raw == null ? "—" : `${num(a.raw, METRICS[a.key].decimals, locale)}`}
            </text>
          </g>
        );
      })}
      <polygon points={poly((a) => a.base)} fill="none" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="5 4" />
      <polygon points={poly((a) => a.cur)} fill="var(--c1)" fillOpacity={0.22} stroke="var(--c1)" strokeWidth={2.2} strokeLinejoin="round" />
      {axes.map((a, i) => a.cur != null && <circle key={a.key} cx={pt(i, a.cur)[0]} cy={pt(i, a.cur)[1]} r={3.5} fill="var(--c1)" />)}
      {missing > 0 && <text x={c} y={size - 4} textAnchor="middle" fontSize={11} fill="var(--muted)">{t("huella.missing", { n: missing })}</text>}
    </svg>
  );
}

// ───────── Línea de vida (año) ─────────
type Zoom = "day" | "week" | "month" | "year";
const WINDOW: Record<Zoom, number> = { day: 14, week: 56, month: 180, year: 365 };

export function YearStrip({ days, today }: { days: EnrichedDay[]; today: string }) {
  const { t, locale } = useApp();
  const [zoom, setZoom] = useState<Zoom>("year");
  const [sel, setSel] = useState(today);
  const n = WINDOW[zoom];
  const from = addDays(today, -(n - 1));
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const range = useMemo(() => Array.from({ length: n }, (_, i) => addDays(from, i)), [from, n]);
  const trips = useMemo(() => tripsOf(days).filter((tr) => tr.to >= from && tr.from <= today), [days, from, today]);
  const cur = byDate.get(sel);
  const move = (delta: number) => {
    const next = addDays(sel, delta);
    if (next <= today && next >= from) setSel(next);
  };
  const H = 120;
  const step = 100 / n;
  const selected = sel >= from ? sel : today;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12, height: "100%", gridTemplateRows: "auto 1fr auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <Seg<Zoom> value={zoom} label={t("huella.zoom")} onChange={setZoom} options={[{ value: "day", label: t("huella.day") }, { value: "week", label: t("huella.week") }, { value: "month", label: t("huella.month") }, { value: "year", label: t("huella.year") }]} />
        <div className="muted" style={{ fontSize: 12 }}>{t("huella.legend")}</div>
      </div>
      <div tabIndex={0} role="application" aria-label={t("huella.strip.aria")} style={{ minHeight: 150, display: "grid", gridTemplateRows: "1fr auto" }}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") (e.preventDefault(), move(-1)); if (e.key === "ArrowRight") (e.preventDefault(), move(1)); }}>
        <svg viewBox={`0 0 100 ${H + 16}`} preserveAspectRatio="none" width="100%" height="100%" aria-hidden>
          {trips.map((tr) => {
            const i0 = Math.max(0, diffDays(from, tr.from));
            const i1 = Math.min(n - 1, diffDays(from, tr.to));
            return <rect key={tr.from} x={i0 * step} y={H + 4} width={(i1 - i0 + 1) * step} height={9} rx={1} fill="var(--c3)" opacity={0.85}><title>{`${tr.city} · ${dmy(tr.from)}`}</title></rect>;
          })}
          {range.map((d, i) => {
            const rec = byDate.get(d)?.recovery ?? null;
            const h = rec == null ? 4 : Math.max(5, (rec / 100) * H);
            return <rect key={d} x={i * step + step * 0.08} y={H - h} width={step * 0.84} height={h} rx={n <= 60 ? 0.8 : 0.2} fill={bandColor(rec)} opacity={d === selected ? 1 : 0.78} stroke={d === selected ? "var(--text)" : "none"} strokeWidth={0.4} onClick={() => setSel(d)} style={{ cursor: "pointer" }} />;
          })}
        </svg>
        <div className="muted" style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginTop: 4 }}>
          <span>{shortDate(from, locale)}</span>
          <span>{shortDate(today, locale)}</span>
        </div>
      </div>
      <div className="card" style={{ background: "var(--surface2)", boxShadow: "none", border: "none", padding: 12, display: "flex", gap: 18, flexWrap: "wrap", alignItems: "baseline" }} aria-live="polite">
        <strong className="num">{dmy(selected)}</strong>
        {cur ? (
          <>
            <Mini label={t("m.recovery")} v={cur.recovery == null ? "—" : `${cur.recovery} %`} />
            <Mini label={t("m.hrv")} v={cur.hrv == null ? "—" : `${cur.hrv} ms`} />
            <Mini label={t("m.rhr")} v={cur.rhr == null ? "—" : `${cur.rhr} lpm`} />
            <Mini label={t("m.sleepHours")} v={hm(cur.sleepHours)} className="hm" />
            <Mini label={t("m.strain")} v={num(cur.strain, 1, locale)} />
            {cur.journal?.city && <span className="chip">✈ {cur.journal.city}</span>}
          </>
        ) : (
          <span className="muted">{t("common.noData")}</span>
        )}
      </div>
    </div>
  );
}
const Mini = ({ label, v, className }: { label: string; v: string; className?: string }) => (
  <span style={{ fontSize: 13 }}><span className="muted">{label} </span><span className={`num${className ? ` ${className}` : ""}`} style={{ fontWeight: 600 }}>{v}</span></span>
);

// ───────── Calendario de recuperación (53 semanas) ─────────
export function CalendarHeat({ days, today, metric = "recovery" as MetricKey }: { days: EnrichedDay[]; today: string; metric?: MetricKey }) {
  const { t, locale } = useApp();
  const isMobile = useIsMobile();
  const isNarrow = useIsNarrow();
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const weeks = 53;
  const lastMon = addDays(today, -weekday(today));
  const startMon = addDays(lastMon, -(weeks - 1) * 7);
  const cell = isNarrow ? 9 : isMobile ? 11 : 14;
  const gap = isMobile ? 2 : 3;
  return (
    <div style={{ overflowX: "auto", paddingBottom: 6 }}>
      <svg width={weeks * (cell + gap) + 26} height={7 * (cell + gap) + 18} role="img" aria-label={t("w.recovery-calendar.name")}>
        {[0, 2, 4, 6].map((r) => (
          <text key={r} x={0} y={18 + r * (cell + gap) + cell - 3} fontSize={10} fill="var(--muted)">{["L", "M", "X", "J", "V", "S", "D"][r]}</text>
        ))}
        {Array.from({ length: weeks }, (_, w) =>
          Array.from({ length: 7 }, (_, r) => {
            const d = addDays(startMon, w * 7 + r);
            if (d > today) return null;
            const v = byDate.get(d)?.[metric] ?? null;
            return (
              <rect key={d} x={26 + w * (cell + gap)} y={14 + r * (cell + gap)} width={cell} height={cell} rx={3} fill={v == null ? "var(--surface2)" : bandColor(v)} opacity={v == null ? 1 : 0.35 + 0.65 * (v / 100)}>
                <title>{`${dmy(d)} · ${v == null ? t("common.noData") : num(v, 0, locale) + (metric === "recovery" ? " %" : "")}`}</title>
              </rect>
            );
          }),
        )}
      </svg>
    </div>
  );
}
