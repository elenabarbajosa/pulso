"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/app-provider";
import { Field, Seg } from "@/components/ui";
import { TemplatePicker } from "@/components/template-picker";
import { TZ_LIST } from "@/lib/tz";
import type { MetricKey } from "@/lib/types";

const CHOICES: MetricKey[] = ["recovery", "hrv", "rhr", "sleepHours", "sleepPerf", "strain", "spo2", "resp", "skinTemp"];

export default function Onboarding() {
  const { t, prefs, setPrefs, mode, user, caps, connection } = useApp();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const steps = [t("onb.s1"), t("onb.s2"), t("onb.s3"), t("onb.s4"), t("onb.s5")];
  const finish = () => {
    setPrefs({ onboarded: true });
    router.replace("/app");
  };
  const toggle = (k: MetricKey) => setPrefs({ metrics: prefs.metrics.includes(k) ? prefs.metrics.filter((x) => x !== k) : [...prefs.metrics, k] });
  return (
    <div style={{ maxWidth: 820, margin: "0 auto", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <ol style={{ display: "flex", gap: 6, listStyle: "none", margin: 0, padding: 0, flexWrap: "wrap" }} aria-label={t("onb.progress")}>
          {steps.map((s, i) => <li key={s} className={`chip ${i === step ? "chip-ok" : ""}`} aria-current={i === step ? "step" : undefined}>{i + 1}. {s}</li>)}
        </ol>
        <button className="btn btn-ghost btn-sm" onClick={finish}>{t("onb.skip")}</button>
      </div>

      <section className="card rise" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16, padding: 24 }} aria-live="polite">
        {step === 0 && (
          <>
            <h1 style={{ fontSize: 26, margin: 0 }}>{(() => { const nm = prefs.displayName || user?.name; return nm ? t("onb.welcome", { name: nm }) : t("onb.welcomeAnon"); })()}</h1>
            <p className="muted" style={{ lineHeight: 1.55 }}>{t("onb.intro")}</p>
            {mode === "demo" ? (
              <p className="chip chip-warn" style={{ whiteSpace: "normal", padding: "8px 12px", borderRadius: 10 }}>{t("demo.bannerText")}</p>
            ) : connection.state === "connected" ? (
              <p className="chip chip-ok" style={{ padding: "8px 12px", borderRadius: 10 }}>{t("onb.connected")}</p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10 }}>
                {caps.whoop ? <a className="btn btn-primary" style={{ justifySelf: "start" }} href="/api/whoop/connect">{t("conn.connectWhoop")}</a> : <p className="muted" style={{ fontSize: 14 }}>{t("onb.noWhoopConfigured")}</p>}
                <p className="muted" style={{ fontSize: 13 }}>{t("onb.skipConnect")}</p>
              </div>
            )}
          </>
        )}
        {step === 1 && (<><h2 style={{ fontSize: 22, margin: 0 }}>{t("onb.pickTemplate")}</h2><p className="muted">{t("onb.templateNote")}</p><TemplatePicker /></>)}
        {step === 2 && (
          <>
            <h2 style={{ fontSize: 22, margin: 0 }}>{t("onb.pickMetrics")}</h2>
            <p className="muted">{t("onb.metricsNote")}</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} role="group" aria-label={t("onb.pickMetrics")}>
              {CHOICES.map((k) => <button key={k} className={`btn ${prefs.metrics.includes(k) ? "btn-primary" : ""}`} aria-pressed={prefs.metrics.includes(k)} onClick={() => toggle(k)}>{t(`m.${k}`)}</button>)}
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <h2 style={{ fontSize: 22, margin: 0 }}>{t("onb.personalize")}</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
              <Field label={t("set.name")}><input className="input" maxLength={60} value={prefs.displayName} onChange={(e) => setPrefs({ displayName: e.target.value })} /></Field>
              <Field label={t("set.homeCity")}><input className="input" maxLength={60} value={prefs.homeCity} onChange={(e) => setPrefs({ homeCity: e.target.value })} /></Field>
              <Field label={t("set.language")}><Seg value={prefs.locale} label={t("set.language")} onChange={(locale) => setPrefs({ locale })} options={[{ value: "es", label: "Español" }, { value: "en", label: "English" }]} /></Field>
              <Field label={t("set.theme")}><Seg value={prefs.theme} label={t("set.theme")} onChange={(theme) => setPrefs({ theme })} options={[{ value: "light", label: t("theme.light") }, { value: "dark", label: t("theme.dark") }, { value: "system", label: t("theme.system") }]} /></Field>
              <Field label={t("set.tz")}>
                <select className="input" value={prefs.tz} onChange={(e) => setPrefs({ tz: e.target.value })}>
                  {[...new Set([prefs.tz, ...TZ_LIST])].map((z) => <option key={z}>{z}</option>)}
                </select>
              </Field>
            </div>
          </>
        )}
        {step === 4 && (<><h2 style={{ fontSize: 22, margin: 0 }}>{t("onb.ready")}</h2><p className="muted" style={{ lineHeight: 1.55 }}>{t("onb.readyText")}</p></>)}

        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <button className="btn" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>{t("common.back")}</button>
          {step < steps.length - 1 ? <button className="btn btn-primary" onClick={() => setStep((s) => s + 1)}>{t("common.next")}</button> : <button className="btn btn-primary" onClick={finish}>{t("onb.enter")}</button>}
        </div>
      </section>
    </div>
  );
}
