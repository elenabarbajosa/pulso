"use client";

import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import type { MetricKey } from "@/lib/types";
import { METRICS } from "@/lib/analytics/metrics";
import { num, shortDate } from "@/lib/format";
import { useApp } from "../app-provider";

export const axisProps = { tick: { fontSize: 11, fill: "var(--muted)" }, axisLine: false, tickLine: false } as const;

/** Anillo de progreso 0-100 con valor centrado */
export function Ring({ value, color = "var(--c1)", size = 120, stroke = 12, label, sub }: { value: number | null; color?: string; size?: number; stroke?: number; label?: string; sub?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }} role="img" aria-label={`${label ?? ""} ${value == null ? "sin dato" : Math.round(v) + "%"}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface2)" strokeWidth={stroke} />
        {value != null && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dasharray .6s ease" }} />
        )}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", textAlign: "center" }}>
        <div className="big" style={{ fontSize: size * 0.27 }}>{value == null ? "—" : Math.round(v)}</div>
        {sub && <div className="muted" style={{ fontSize: Math.max(10, size * 0.09) }}>{sub}</div>}
      </div>
    </div>
  );
}

export interface Pt {
  date: string;
  v: number | null;
}

/** Línea / banda de línea base / barras. Los huecos (null) se dejan como huecos, no como ceros. */
export function SeriesChart({ data, metric, kind, baseline, target, height = "100%", color = "var(--c1)", unit }: {
  data: Pt[];
  metric: MetricKey;
  kind: "line" | "band" | "bar";
  baseline?: { lo: number; hi: number; mean: number } | null;
  target?: number | null;
  height?: number | string;
  color?: string;
  unit?: string;
}) {
  const { locale } = useApp();
  const m = METRICS[metric];
  const rows = data.map((d) => ({ date: d.date, v: d.v }));
  const dom: [number | string, number | string] = m.domain ?? ["auto", "auto"];
  const tick = Math.max(0, Math.floor(rows.length / 5) - 1);
  const fmt = (v: unknown) => `${num(typeof v === "number" ? v : null, m.decimals, locale)} ${unit ?? m.unit}`.trim();
  const common = (
    <>
      <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
      <XAxis dataKey="date" {...axisProps} interval={tick} tickFormatter={(d: string) => shortDate(d, locale)} minTickGap={24} />
      <YAxis {...axisProps} width={34} domain={dom} tickFormatter={(v: number) => num(v, m.decimals > 0 && v % 1 ? 1 : 0, locale)} />
      <Tooltip
        contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12, color: "var(--text)" }}
        labelFormatter={(d) => shortDate(String(d), locale)}
        formatter={(v) => [fmt(v), ""]}
        separator=""
      />
    </>
  );
  return (
    <ResponsiveContainer width="100%" height={height as number | `${number}%`}>
      {kind === "bar" ? (
        <BarChart data={rows} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
          {common}
          {baseline && <ReferenceLine y={baseline.mean} stroke="var(--muted)" strokeDasharray="4 4" />}
          {target != null && <ReferenceLine y={target} stroke="var(--accent)" strokeDasharray="2 4" />}
          <Bar dataKey="v" fill={color} radius={[3, 3, 0, 0]} maxBarSize={18} isAnimationActive={false} />
        </BarChart>
      ) : (
        <ComposedChart data={rows} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
          {common}
          {baseline && kind === "band" && <ReferenceArea y1={baseline.lo} y2={baseline.hi} fill="var(--c2)" fillOpacity={0.14} strokeOpacity={0} />}
          {baseline && <ReferenceLine y={baseline.mean} stroke="var(--muted)" strokeDasharray="4 4" />}
          {target != null && <ReferenceLine y={target} stroke="var(--accent)" strokeDasharray="2 4" />}
          <Area type="monotone" dataKey="v" stroke="none" fill={color} fillOpacity={0.1} connectNulls={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} activeDot={{ r: 4 }} />
        </ComposedChart>
      )}
    </ResponsiveContainer>
  );
}

export function Scatter2({ pts, xLabel, yLabel }: { pts: { x: number; y: number }[]; xLabel: string; yLabel: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ScatterChart margin={{ top: 8, right: 8, bottom: 16, left: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeOpacity={0.6} />
        <XAxis type="number" dataKey="x" name={xLabel} {...axisProps} domain={["auto", "auto"]} label={{ value: xLabel, position: "insideBottom", offset: -8, fontSize: 11, fill: "var(--muted)" }} />
        <YAxis type="number" dataKey="y" name={yLabel} {...axisProps} width={34} domain={[0, 100]} />
        <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }} />
        <Scatter data={pts} fill="var(--c2)" fillOpacity={0.55} isAnimationActive={false} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

export const sparkPath = (vals: (number | null)[], w: number, h: number) => {
  const v = vals.filter((x): x is number => x != null);
  if (v.length < 2) return "";
  const mn = Math.min(...v);
  const mx = Math.max(...v);
  const span = mx - mn || 1;
  let d = "";
  let pen = false;
  vals.forEach((x, i) => {
    if (x == null) {
      pen = false;
      return;
    }
    const px = (i / (vals.length - 1)) * w;
    const py = h - ((x - mn) / span) * (h - 4) - 2;
    d += `${pen ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)} `;
    pen = true;
  });
  return d;
};

export function Spark({ values, color = "var(--c1)", height = 32 }: { values: (number | null)[]; color?: string; height?: number }) {
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" width="100%" height={height} aria-hidden>
      <path d={sparkPath(values, 100, height)} fill="none" stroke={color} strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
