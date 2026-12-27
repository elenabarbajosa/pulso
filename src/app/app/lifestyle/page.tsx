"use client";

import { useMemo, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { JournalEntry } from "@/lib/types";
import { SectionPage, mk } from "@/components/section-page";
import { useApp } from "@/components/app-provider";
import { Field, Toggle } from "@/components/ui";
import { dmy } from "@/lib/format";

const items = mk("lifestyle", [["huella-timeline", "XL"], ["trips-impact", "M"], ["lifestyle-factors", "M"]]);

export default function Page() {
  return <SectionPage page="lifestyle" titleKey="nav.lifestyle" items={items} defaultPeriod="365d" extra={<Journal />} />;
}

function Journal() {
  const { journal, saveJournal, removeJournal, today, t, prefs, toast } = useApp();
  const blank = (date: string): JournalEntry => ({ date, alcohol: false, caffeine: null, stress: null, city: null, note: "", tags: [] });
  const [date, setDate] = useState(today);
  const found = useMemo(() => journal.find((j) => j.date === date), [journal, date]);
  const [e, setE] = useState<JournalEntry>(found ?? blank(today));
  const [tagText, setTagText] = useState("");
  const load = (d: string) => {
    setDate(d);
    setE(journal.find((j) => j.date === d) ?? blank(d));
    setTagText("");
  };
  const recent = [...journal].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, alignItems: "start" }}>
      <section className="card" aria-labelledby="jr-title">
        <h2 id="jr-title" className="tile-title" style={{ fontFamily: "var(--font-body)", marginBottom: 12 }}>{t("journal.title")}</h2>
        <form style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }} onSubmit={(ev) => {
          ev.preventDefault();
          const tags = [...new Set([...e.tags, ...tagText.split(",").map((x) => x.trim()).filter(Boolean)])].slice(0, 10);
          void saveJournal({ ...e, date, city: e.city?.trim() || null, tags }).then(() => toast(t("journal.saved")));
          setTagText("");
        }}>
          <Field label={t("common.date")}><input className="input" type="date" max={today} value={date} onChange={(ev) => ev.target.value && load(ev.target.value)} /></Field>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "end" }}>
            <Toggle checked={e.alcohol} onChange={(v) => setE({ ...e, alcohol: v })} label={t("factor.alcohol")} />
            <Field label={t("journal.caffeine")}><input className="input" style={{ width: 90 }} type="number" min={0} max={20} value={e.caffeine ?? ""} onChange={(ev) => setE({ ...e, caffeine: ev.target.value === "" ? null : Math.max(0, Math.min(20, Math.round(+ev.target.value))) })} /></Field>
          </div>
          <div role="group" aria-label={t("journal.stress")} style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <span className="muted" style={{ fontSize: 13, marginRight: 6 }}>{t("journal.stress")}</span>
            {[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} className={`btn btn-sm btn-icon ${e.stress === n ? "btn-primary" : ""}`} aria-pressed={e.stress === n} onClick={() => setE({ ...e, stress: e.stress === n ? null : n })}>{n}</button>)}
          </div>
          <Field label={t("journal.city", { home: prefs.homeCity || "—" })}><input className="input" maxLength={60} value={e.city ?? ""} onChange={(ev) => setE({ ...e, city: ev.target.value })} /></Field>
          <Field label={t("journal.tags")}>
            <input className="input" maxLength={80} placeholder={e.tags.join(", ") || t("journal.tagsHint")} value={tagText} onChange={(ev) => setTagText(ev.target.value)} />
          </Field>
          <Field label={t("journal.note")}><textarea className="input" rows={3} maxLength={1000} value={e.note} onChange={(ev) => setE({ ...e, note: ev.target.value })} /></Field>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-primary" type="submit">{t("common.save")}</button>
            {found && <button type="button" className="btn btn-danger" onClick={() => { void removeJournal(date).then(() => { setE(blank(date)); toast(t("journal.deleted")); }); }}>{t("common.delete")}</button>}
          </div>
        </form>
      </section>
      <section className="card" aria-labelledby="jl-title">
        <h2 id="jl-title" className="tile-title" style={{ fontFamily: "var(--font-body)", marginBottom: 8 }}>{t("journal.recent")}</h2>
        {recent.length === 0 ? <p className="muted">{t("journal.empty")}</p> : (
          <div className="table-wrap" style={{ maxHeight: 460, overflow: "auto" }}>
            <table className="t">
              <thead><tr><th>{t("common.date")}</th><th>{t("journal.summary")}</th><th /></tr></thead>
              <tbody>
                {recent.map((j) => (
                  <tr key={j.date}>
                    <td className="num" style={{ whiteSpace: "nowrap" }}>{dmy(j.date)}</td>
                    <td style={{ fontSize: 13 }}>
                      {j.city && <span className="chip" style={{ marginRight: 6 }}>✈ {j.city}</span>}
                      {j.alcohol && <span className="chip" style={{ marginRight: 6 }}>{t("factor.alcohol")}</span>}
                      {j.caffeine != null && <span className="muted" style={{ marginRight: 8 }}>☕ {j.caffeine}</span>}
                      {j.stress != null && <span className="muted" style={{ marginRight: 8 }}>{t("journal.stress")} {j.stress}/5</span>}
                      {j.note && <span className="muted">{j.note.slice(0, 60)}</span>}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <button className="btn btn-ghost btn-sm btn-icon" aria-label={`${t("common.edit")} ${dmy(j.date)}`} onClick={() => load(j.date)}><Pencil size={14} /></button>
                      <button className="btn btn-ghost btn-sm btn-icon" aria-label={`${t("common.delete")} ${dmy(j.date)}`} onClick={() => void removeJournal(j.date)}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
