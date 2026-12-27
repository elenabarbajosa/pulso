"use client";

import { useState } from "react";
import { CalendarRange } from "lucide-react";
import type { PeriodPreset } from "@/lib/types";
import { PERIODS } from "@/lib/dashboard/catalog";
import { addDays } from "@/lib/time";
import { useApp } from "./app-provider";
import { Dialog, Field } from "./ui";

export interface PeriodValue {
  preset: PeriodPreset;
  custom?: { from: string; to: string };
}

export function PeriodPicker({ value, onChange, compact }: { value: PeriodValue; onChange: (v: PeriodValue) => void; compact?: boolean }) {
  const { t, today } = useApp();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(value.custom?.from ?? addDays(today, -29));
  const [to, setTo] = useState(value.custom?.to ?? today);
  const invalid = !from || !to || from > to || to > today;
  return (
    <>
      <div className="seg" role="group" aria-label={t("period.label")}>
        {PERIODS.filter((p) => !compact || ["7d", "30d", "90d", "365d"].includes(p)).map((p) => (
          <button key={p} type="button" aria-pressed={value.preset === p} onClick={() => onChange({ preset: p })}>{t(`period.${p}`)}</button>
        ))}
        <button type="button" aria-pressed={value.preset === "custom"} onClick={() => setOpen(true)} aria-label={t("period.custom")}>
          <CalendarRange size={14} style={{ verticalAlign: "-2px" }} /> {compact ? "" : t("period.custom")}
        </button>
      </div>
      {open && (
        <Dialog title={t("period.custom")} onClose={() => setOpen(false)} footer={<>
          <button className="btn" onClick={() => setOpen(false)}>{t("common.cancel")}</button>
          <button className="btn btn-primary" disabled={invalid} onClick={() => { onChange({ preset: "custom", custom: { from, to } }); setOpen(false); }}>{t("common.apply")}</button>
        </>}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label={t("period.from")}><input className="input" type="date" max={today} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label={t("period.to")}><input className="input" type="date" max={today} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
          {invalid && <p style={{ color: "var(--bad)", fontSize: 13, marginTop: 10 }}>{t("period.invalid")}</p>}
        </Dialog>
      )}
    </>
  );
}
