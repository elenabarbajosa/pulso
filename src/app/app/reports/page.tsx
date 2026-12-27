"use client";

import { useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { Field, Seg } from "@/components/ui";
import { renderInsight } from "@/components/insight-text";
import { buildReport, reportCsv, type ReportType } from "@/lib/reports";
import { METRICS } from "@/lib/analytics";
import { dmy, hm, num, signed } from "@/lib/format";
import { sportLabel } from "@/lib/i18n";

const TYPES: ReportType[] = ["daily", "weekly", "monthly", "quarterly", "annual"];

export default function ReportsPage() {
  const { days, today, t, locale, prefs, mode, toast } = useApp();
  const [type, setType] = useState<ReportType>("weekly");
  const [anchor, setAnchor] = useState(today);
  const rep = useMemo(() => buildReport(days, type, anchor > today ? today : anchor, today), [days, type, anchor, today]);

  const downloadCsv = () => {
    const header: Record<string, string> = { date: t("common.date"), workouts: t("nav.activity"), alcohol: t("factor.alcohol"), caffeine: t("journal.caffeine"), stress: t("journal.stress"), city: t("trips.city") };
    for (const k of Object.keys(METRICS)) header[k] = t(`m.${k}`);
    const csv = reportCsv(days, rep.range, locale, header);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `pulso-${type}-${rep.range.from}_${rep.range.to}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(t("reports.csvDone"));
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
      <div className="no-print" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 650, margin: 0 }}>{t("nav.reports")}</h1>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 14 }}>{t("nav.reports.desc")}</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <Seg value={type} label={t("reports.type")} onChange={setType} options={TYPES.map((x) => ({ value: x, label: t(`reports.${x}`) }))} />
          <Field label={t("reports.anchor")}><input className="input" type="date" max={today} value={anchor} onChange={(e) => e.target.value && setAnchor(e.target.value)} /></Field>
          <button className="btn" onClick={downloadCsv}><Download size={15} /> CSV</button>
          <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> {t("reports.print")}</button>
        </div>
      </div>

      <article className="card" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 18 }} aria-label={t(`reports.${type}`)}>
        <header>
          <div className="tile-title">{t(`reports.${type}`)} · Pulso{mode === "demo" ? ` · ${t("demo.dataLabel")}` : ""}</div>
          <h2 style={{ fontSize: 26, margin: "4px 0" }}>{rep.range.from === rep.range.to ? dmy(rep.range.from) : `${dmy(rep.range.from)} – ${dmy(rep.range.to)}`}</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            {prefs.displayName && `${prefs.displayName} · `}{t("reports.compared", { from: dmy(rep.prev.from), to: dmy(rep.prev.to) })} · {t("reports.coverage", { pct: num(rep.coverage * 100, 0, locale) })}
          </p>
        </header>

        <div className="table-wrap">
          <table className="t">
            <thead><tr><th>{t("common.metric")}</th><th className="r">{t("reports.mean")}</th><th className="r">{t("reports.min")}</th><th className="r">{t("reports.max")}</th><th className="r">{t("common.previous")}</th><th className="r">Δ</th><th className="r">n</th></tr></thead>
            <tbody>
              {rep.rows.map((r) => {
                const dec = METRICS[r.key].decimals;
                const f = (v: number | null) => (r.key === "sleepHours" || r.key === "deepH" || r.key === "remH" ? hm(v) : num(v, dec, locale));
                return (
                  <tr key={r.key}>
                    <td>{t(`m.${r.key}`)} <span className="muted" style={{ fontSize: 11 }}>{METRICS[r.key].unit}</span></td>
                    <td className="r"><b>{f(r.mean)}</b></td><td className="r muted">{f(r.min)}</td><td className="r muted">{f(r.max)}</td>
                    <td className="r muted">{f(r.prevMean)}</td><td className="r">{r.diff == null ? "—" : signed(r.diff, dec, locale)}</td><td className="r muted">{r.n}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
          <section>
            <h3 className="tile-title" style={{ fontFamily: "var(--font-body)", marginBottom: 6 }}>{t("nav.activity")}</h3>
            {rep.workouts.count === 0 ? <p className="muted">{t("workouts.none")}</p> : (
              <>
                <p><b className="num">{rep.workouts.count}</b> {t("reports.sessions")} · <b className="num">{hm(rep.workouts.minutes / 60)}</b></p>
                <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{rep.workouts.bySport.slice(0, 5).map(([s, m]) => <li key={s}>{sportLabel(t, s)}: {hm(m / 60)}</li>)}</ul>
              </>
            )}
          </section>
          <section>
            <h3 className="tile-title" style={{ fontFamily: "var(--font-body)", marginBottom: 6 }}>{t("nav.lifestyle")}</h3>
            <p className="muted">{t("reports.journalDays", { n: rep.journalDays })}</p>
            {rep.trips.length ? <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{rep.trips.map((tr) => <li key={tr.from}>✈ {tr.city} · {dmy(tr.from)} ({tr.days} {t("trips.days").toLowerCase()})</li>)}</ul> : <p className="muted">{t("trips.none")}</p>}
          </section>
        </div>

        {rep.insights.length > 0 && (
          <section>
            <h3 className="tile-title" style={{ fontFamily: "var(--font-body)", marginBottom: 6 }}>{t("w.insights.name")}</h3>
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6 }}>{rep.insights.map((i) => <li key={i.id}>{renderInsight(i, t, locale)}</li>)}</ul>
          </section>
        )}
        <footer className="muted" style={{ fontSize: 12, borderTop: "1px solid var(--border)", paddingTop: 10 }}>{t("reports.disclaimer")}</footer>
      </article>
    </div>
  );
}
