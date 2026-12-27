"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { EnrichedDay, JournalEntry } from "@/lib/types";
import { daysIn, factorDays, factorEffect, mean, series, tripsOf, valid, type Factor } from "@/lib/analytics";
import { dmy, num, signed, hm } from "@/lib/format";
import { useApp } from "../app-provider";
import { Empty, Toggle } from "../ui";
import { YearStrip } from "../charts/special";
import { WidgetShell, type WidgetProps } from "./shell";
import { useIsMobile } from "@/hooks/media-query";

export function HuellaTimeline({ p }: { p: WidgetProps }) {
  const { days, today, t } = useApp();
  const upTo = days.filter((d) => d.date <= p.range.to);
  if (upTo.length < 7) return <WidgetShell meta={p.meta}><Empty text={t("common.noDataPeriod")} hint={t("common.noDataHint")} /></WidgetShell>;
  return (
    <WidgetShell meta={p.meta}>
      <YearStrip days={upTo} today={p.range.to > today ? today : p.range.to} />
    </WidgetShell>
  );
}

export function TripsImpact({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const isMobile = useIsMobile();
  const year = days.filter((d) => d.date <= p.range.to).slice(-365);
  const trips = useMemo(() => tripsOf(year).reverse(), [year]);
  const nonTrip = year.filter((d) => !d.journal?.city);
  const baseRec = mean(series(nonTrip, "recovery"));
  const eff = factorEffect(year, "travel", "recovery");
  const effH = factorEffect(year, "travel", "hrv");
  if (!trips.length) return <WidgetShell meta={p.meta}><Empty text={t("trips.none")} hint={t("trips.noneHint")} /></WidgetShell>;
  return (
    <WidgetShell meta={p.meta} right={<span className="chip">{trips.length}</span>}>
      <div style={{ height: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
        {eff ? (
          <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
            <div><div className="big" style={{ fontSize: isMobile ? 22 : 30 }}>{signed(eff.diff, 0, locale)}<span className="muted" style={{ fontSize: 13 }}> pts</span></div><div className="muted" style={{ fontSize: 11, lineHeight: 1.35 }}>{t("m.recovery")} · {t("trips.vsHome")} (n={eff.nA}/{eff.nB})</div></div>
            {effH && <div><div className="big" style={{ fontSize: isMobile ? 22 : 30 }}>{signed(effH.diff, 0, locale)}<span className="muted" style={{ fontSize: 13 }}> ms</span></div><div className="muted" style={{ fontSize: 11 }}>{t("m.hrv")}</div></div>}
          </div>
        ) : <div className="muted" style={{ fontSize: 13 }}>{t("trips.few")}</div>}
        <div className="table-wrap" style={{ overflow: "auto", flex: 1 }}>
          <table className="t">
            <thead><tr><th>{t("trips.city")}</th><th>{t("common.date")}</th><th className="r">{t("trips.days")}</th><th className="r">{t("m.recovery")}</th></tr></thead>
            <tbody>
              {trips.slice(0, 8).map((tr) => {
                const r = mean(daysIn(year, { from: tr.from, to: tr.to }).map((d) => d.recovery));
                return (
                  <tr key={tr.from}><td>✈ {tr.city}</td><td className="num">{dmy(tr.from).slice(0, 5)}</td><td className="r">{tr.days}</td>
                    <td className="r">{r == null ? "—" : <><b>{num(r, 0, locale)}</b> {baseRec != null && <span className="muted">({signed(r - baseRec, 0, locale)})</span>}</>}</td></tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ fontSize: 12 }}>{t("corr.note")}</p>
      </div>
    </WidgetShell>
  );
}

export function LifestyleFactors({ p }: { p: WidgetProps }) {
  const { days, t, locale } = useApp();
  const cur = days.filter((d) => d.date <= p.range.to);
  const win = daysIn(cur, p.range);
  const factors: { f: Factor; label: string }[] = [
    { f: "alcohol", label: t("factor.alcohol") },
    { f: "caffeineHigh", label: t("factor.caffeine") },
    { f: "stressHigh", label: t("factor.stress") },
  ];
  const rows = factors.map(({ f, label }) => ({ f, label, n: factorDays(win, f), hrv: factorEffect(cur.filter((d) => d.date >= p.range.from), f, "hrv"), rec: factorEffect(cur.filter((d) => d.date >= p.range.from), f, "recovery") }));
  if (!win.some((d) => d.journal)) return <WidgetShell meta={p.meta}><Empty text={t("factors.noJournal")} hint={t("factors.noJournalHint")} /></WidgetShell>;
  return (
    <WidgetShell meta={p.meta}>
      <div className="table-wrap" style={{ overflow: "auto", height: "100%" }}>
        <table className="t">
          <thead><tr><th>{t("common.factor")}</th><th className="r">{t("common.days")}</th><th className="r">Δ {t("m.hrv")}</th><th className="r">Δ {t("m.recovery")}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.f}>
                <td>{r.label}</td>
                <td className="r">{r.n}</td>
                <Cell w={r.hrv} unit="ms" />
                <Cell w={r.rec} unit="pts" />
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>{t("factors.note")}</p>
      </div>
    </WidgetShell>
  );
  function Cell({ w, unit }: { w: ReturnType<typeof factorEffect>; unit: string }) {
    if (!w) return <td className="r muted" title={t("common.notEnough")}>—</td>;
    return <td className="r"><b>{signed(w.diff, 0, locale)}</b> {unit} <span className="muted" style={{ fontSize: 11 }}>{w.p < 0.05 ? "✓" : "·"} {w.p < 0.01 ? "p<0,01".replace(",", locale === "es" ? "," : ".") : `p=${num(w.p, 2, locale)}`}</span></td>;
  }
}

export function JournalQuick({ p }: { p: WidgetProps }) {
  const { journal, saveJournal, today, t, prefs, toast } = useApp();
  const existing = journal.find((j) => j.date === today);
  const blank: JournalEntry = { date: today, alcohol: false, caffeine: null, stress: null, city: null, note: "", tags: [] };
  const [e, setE] = useState<JournalEntry>(existing ?? blank);
  useEffect(() => setE(existing ?? { ...blank }), [today, existing?.note, existing?.stress, existing?.city, existing?.alcohol, existing?.caffeine]); // eslint-disable-line react-hooks/exhaustive-deps
  const compact = p.size === "S";
  return (
    <WidgetShell meta={p.meta} right={<span className="muted num" style={{ fontSize: 12 }}>{dmy(today)}</span>}>
      <form style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10, height: "100%", alignContent: "start", overflow: "auto" }} onSubmit={(ev) => { ev.preventDefault(); void saveJournal({ ...e, city: e.city?.trim() || null }).then(() => toast(t("journal.saved"))); }}>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
          <Toggle checked={e.alcohol} onChange={(v) => setE({ ...e, alcohol: v })} label={t("factor.alcohol")} />
          <label className="field" style={{ gridTemplateColumns: "auto 70px", alignItems: "center", display: "grid", gap: 8 }}>
            <span>{t("journal.caffeine")}</span>
            <input className="input" type="number" min={0} max={20} inputMode="numeric" value={e.caffeine ?? ""} onChange={(ev) => setE({ ...e, caffeine: ev.target.value === "" ? null : Math.max(0, Math.min(20, Math.round(+ev.target.value))) })} />
          </label>
        </div>
        <div role="group" aria-label={t("journal.stress")} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <span className="muted" style={{ fontSize: 13, marginRight: 4 }}>{t("journal.stress")}</span>
          {[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} className={`btn btn-sm btn-icon ${e.stress === n ? "btn-primary" : ""}`} aria-pressed={e.stress === n} onClick={() => setE({ ...e, stress: e.stress === n ? null : n })}>{n}</button>)}
        </div>
        {!compact && (
          <>
            <input className="input" placeholder={t("journal.city", { home: prefs.homeCity || "—" })} aria-label={t("journal.city", { home: prefs.homeCity || "—" })} maxLength={60} value={e.city ?? ""} onChange={(ev) => setE({ ...e, city: ev.target.value })} />
            <input className="input" placeholder={t("journal.note")} aria-label={t("journal.note")} maxLength={1000} value={e.note} onChange={(ev) => setE({ ...e, note: ev.target.value })} />
          </>
        )}
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button className="btn btn-primary btn-sm" type="submit">{t("common.save")}</button>
          <Link className="muted" style={{ fontSize: 13 }} href="/app/lifestyle">{t("journal.open")}</Link>
        </div>
      </form>
    </WidgetShell>
  );
}

export function Goals({ p }: { p: WidgetProps }) {
  const { days, goals, t, locale } = useApp();
  const last7 = days.filter((d) => d.date <= p.range.to).slice(-7);
  const sleep = mean(series(last7, "sleepHours"));
  const rec = mean(series(last7, "recovery"));
  const wk = last7.filter((d) => d.workouts.length).length;
  if (!valid(series(last7, "sleepHours")).length) return <WidgetShell meta={p.meta}><Empty text={t("common.noDataPeriod")} hint={t("common.noDataHint")} /></WidgetShell>;
  const rows = [
    { l: t("goals.sleep"), v: sleep, target: goals.sleepHours, fmt: (x: number | null) => hm(x), pct: sleep == null ? 0 : sleep / goals.sleepHours },
    { l: t("goals.workouts"), v: wk, target: goals.weeklyWorkouts, fmt: (x: number | null) => `${x ?? 0}`, pct: wk / Math.max(1, goals.weeklyWorkouts) },
    { l: t("goals.recovery"), v: rec, target: goals.recoveryTarget, fmt: (x: number | null) => `${num(x, 0, locale)} %`, pct: rec == null ? 0 : rec / goals.recoveryTarget },
  ];
  return (
    <WidgetShell meta={p.meta} right={<span className="muted" style={{ fontSize: 12 }}>{t("goals.last7")}</span>}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14, alignContent: "center", height: "100%" }}>
        {rows.map((r) => (
          <div key={r.l} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13, flexWrap: "wrap" }}><span style={{ minWidth: 0 }}>{r.l}</span><span className="num hm" style={{ flex: "none", textAlign: "right" }}><b>{r.fmt(r.v)}</b> <span className="muted">/ {r.l === t("goals.sleep") ? hm(r.target) : r.l === t("goals.recovery") ? `${r.target}\u00a0%` : r.target}</span></span></div>
            <div style={{ height: 8, background: "var(--surface2)", borderRadius: 4 }} role="progressbar" aria-valuenow={Math.round(Math.min(1, r.pct) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={r.l}>
              <div style={{ height: 8, borderRadius: 4, width: `${Math.min(1, r.pct) * 100}%`, background: r.pct >= 1 ? "var(--ok)" : "var(--c2)" }} />
            </div>
          </div>
        ))}
        <Link className="muted" style={{ fontSize: 12 }} href="/app/settings#goals">{t("goals.edit")}</Link>
      </div>
    </WidgetShell>
  );
}

export type { EnrichedDay };
