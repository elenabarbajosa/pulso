"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, LogOut, RefreshCw, Trash2, Unplug } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { Dialog, Field, Seg } from "@/components/ui";
import { TemplatePicker } from "@/components/template-picker";
import { doSignOut } from "@/app/actions";
import { TZ_LIST } from "@/lib/tz";
import { dmy } from "@/lib/format";
import { demoStore } from "@/lib/client/store";
import { isValidTz } from "@/lib/time";

function Section({ id, title, desc, children }: { id: string; title: string; desc?: string; children: ReactNode }) {
  return (
    <section id={id} className="card" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14, scrollMarginTop: 16 }} aria-labelledby={`${id}-t`}>
      <div>
        <h2 id={`${id}-t`} style={{ fontSize: 18, fontWeight: 650, margin: 0 }}>{title}</h2>
        {desc && <p className="muted" style={{ fontSize: 13, margin: "4px 0 0", lineHeight: 1.5 }}>{desc}</p>}
      </div>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  );
}

function Settings() {
  const { t, prefs, setPrefs, goals, setGoals, mode, user, caps, connection, syncing, syncNow, disconnect, exportData, deleteAccount, toast, views, whoopAvailable } = useApp();
  const router = useRouter();
  const q = useSearchParams();
  const [confirmDel, setConfirmDel] = useState(false);
  const [confirmDisc, setConfirmDisc] = useState(false);
  const [typed, setTyped] = useState("");
  const [purge, setPurge] = useState(false);
  const [tz, setTz] = useState(prefs.tz);
  const [g, setG] = useState(goals);
  useEffect(() => setG(goals), [goals]);
  useEffect(() => setTz(prefs.tz), [prefs.tz]);

  useEffect(() => {
    const w = q.get("whoop");
    if (!w) return;
    if (w === "connected") {
      toast(t("conn.justConnected"));
      void syncNow();
    } else toast(t(`conn.err.${w}`), "warn");
    router.replace("/app/settings#whoop");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const whoopReady = whoopAvailable || caps.whoop;
  const connected = connection.state === "connected" || connection.state === "needs_reconnect";

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16, maxWidth: 900 }}>
      <h1 style={{ fontSize: 28, fontWeight: 650, margin: 0 }}>{t("nav.settings")}</h1>

      <Section id="profile" title={t("set.profile")}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
          <Field label={t("set.name")}><input className="input" maxLength={60} value={prefs.displayName} onChange={(e) => setPrefs({ displayName: e.target.value })} /></Field>
          <Field label={t("set.homeCity")}><input className="input" maxLength={60} value={prefs.homeCity} onChange={(e) => setPrefs({ homeCity: e.target.value })} /></Field>
          {mode === "real" && <Field label={t("set.account")}><input className="input" readOnly value={user?.email ?? user?.name ?? ""} /></Field>}
        </div>
      </Section>

      <Section id="whoop" title={t("set.whoop")} desc={mode === "demo" ? t("set.whoopDemo") : t("set.whoopDesc")}>
        {mode === "demo" ? (
          <p className="chip chip-warn" style={{ whiteSpace: "normal", padding: "8px 12px", borderRadius: 10 }}>{t("demo.bannerText")}</p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span className={`chip ${connection.state === "connected" ? "chip-ok" : connection.state === "needs_reconnect" ? "chip-warn" : ""}`}>{t(`conn.state.${connection.state}`)}</span>
              {connection.lastSyncAt && <span className="muted num" style={{ fontSize: 13 }}>{t("conn.last")} {dmy(connection.lastSyncAt.slice(0, 10))}</span>}
              {connection.lastSyncOk === false && <span className="chip chip-bad">{connection.lastError ?? t("conn.error")}</span>}
              {connected && !connection.backfillDone && <span className="chip">{t("conn.backfill", { date: connection.backfillOldest ? dmy(connection.backfillOldest) : "…" })}</span>}
            </div>
            {!whoopReady && <p className="muted" style={{ fontSize: 13 }}>{t("conn.notConfigured")}</p>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {(!connected || connection.state === "needs_reconnect") && whoopReady && <a className="btn btn-primary" href="/api/whoop/connect">{connection.state === "needs_reconnect" ? t("conn.reconnect") : t("conn.connectWhoop")}</a>}
              {connected && <button className="btn" onClick={() => void syncNow()} disabled={syncing}><RefreshCw size={15} /> {syncing ? t("conn.syncing") : t("conn.sync")}</button>}
              {connected && <button className="btn btn-danger" onClick={() => setConfirmDisc(true)}><Unplug size={15} /> {t("conn.disconnect")}</button>}
            </div>
            {connection.scopes.length > 0 && <p className="muted" style={{ fontSize: 12 }}>{t("conn.scopes")}: {connection.scopes.join(", ")}</p>}
          </div>
        )}
      </Section>

      <Section id="appearance" title={t("set.appearance")}>
        <Field label={t("set.template")}><TemplatePicker /></Field>
        <p className="muted" style={{ fontSize: 13 }}>{t("set.templateNote")}</p>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
          <Field label={t("set.theme")}><Seg value={prefs.theme} label={t("set.theme")} onChange={(theme) => setPrefs({ theme })} options={[{ value: "light", label: t("theme.light") }, { value: "dark", label: t("theme.dark") }, { value: "system", label: t("theme.system") }]} /></Field>
          <Field label={t("set.density")}><Seg value={prefs.density} label={t("set.density")} onChange={(density) => setPrefs({ density })} options={[{ value: "comfortable", label: t("density.comfortable") }, { value: "compact", label: t("density.compact") }]} /></Field>
        </div>
      </Section>

      <Section id="language" title={t("set.langTz")}>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "end" }}>
          <Field label={t("set.language")}><Seg value={prefs.locale} label={t("set.language")} onChange={(locale) => setPrefs({ locale })} options={[{ value: "es", label: "Español" }, { value: "en", label: "English" }]} /></Field>
          <Field label={t("set.tz")}>
            <input className="input" list="tzlist" style={{ minWidth: 260 }} value={tz} onChange={(e) => { setTz(e.target.value); if (isValidTz(e.target.value)) setPrefs({ tz: e.target.value }); }} aria-invalid={!isValidTz(tz)} />
            <datalist id="tzlist">{TZ_LIST.map((z) => <option key={z} value={z} />)}</datalist>
          </Field>
          {!isValidTz(tz) && <span role="alert" style={{ color: "var(--bad)", fontSize: 13 }}>{t("set.tzInvalid")}</span>}
        </div>
      </Section>

      <Section id="dashboard" title={t("set.dashboard")}>
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "end" }}>
          <Field label={t("set.defaultView")}>
            <select className="input" value={prefs.defaultViewId} onChange={(e) => setPrefs({ defaultViewId: e.target.value })}>
              {views.map((v) => <option key={v.id} value={v.id}>{v.nameKey ? t(v.nameKey) : v.name}</option>)}
            </select>
          </Field>
          <Field label={t("edit.mobileMode")}><Seg value={prefs.mobileMode} label={t("edit.mobileMode")} onChange={(mobileMode) => setPrefs({ mobileMode })} options={[{ value: "auto", label: t("edit.mobileAuto") }, { value: "custom", label: t("edit.mobileCustom") }]} /></Field>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>{t("set.viewsCount", { n: views.length })} <a href="/app" style={{ textDecoration: "underline" }}>{t("views.manage")}</a></p>
      </Section>

      <Section id="goals" title={t("set.goals")}>
        <form style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); setGoals(g); toast(t("journal.saved")); }}>
          <Field label={t("goals.sleep")}><input className="input" type="number" step="0.25" min={4} max={12} value={g.sleepHours} onChange={(e) => setG({ ...g, sleepHours: Math.max(4, Math.min(12, +e.target.value || 4)) })} /></Field>
          <Field label={t("goals.workouts")}><input className="input" type="number" min={0} max={21} value={g.weeklyWorkouts} onChange={(e) => setG({ ...g, weeklyWorkouts: Math.max(0, Math.min(21, Math.round(+e.target.value || 0))) })} /></Field>
          <Field label={t("goals.recovery")}><input className="input" type="number" min={0} max={100} value={g.recoveryTarget} onChange={(e) => setG({ ...g, recoveryTarget: Math.max(0, Math.min(100, Math.round(+e.target.value || 0))) })} /></Field>
          <button className="btn btn-primary" type="submit">{t("common.save")}</button>
        </form>
      </Section>

      <Section id="privacy" title={t("set.privacy")} desc={t("set.privacyDesc")}>
        <ul className="muted" style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
          <li>{t("priv.1")}</li><li>{t("priv.2")}</li><li>{t("priv.3")}</li><li>{t("priv.4")}</li>
        </ul>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn" onClick={() => void exportData().catch(() => toast(t("toast.saveError"), "warn"))}><Download size={15} /> {t("set.export")}</button>
          <button className="btn btn-danger" onClick={() => setConfirmDel(true)}><Trash2 size={15} /> {mode === "demo" ? t("set.resetDemo") : t("set.deleteAccount")}</button>
          {mode === "real" && (
            <form action={doSignOut}><button className="btn" type="submit"><LogOut size={15} /> {t("set.signOut")}</button></form>
          )}
        </div>
        {caps.invite && mode === "real" && <p className="muted" style={{ fontSize: 12 }}>{t("set.inviteNote")}</p>}
      </Section>

      {confirmDisc && (
        <Dialog title={t("conn.disconnect")} onClose={() => setConfirmDisc(false)} footer={<>
          <button className="btn" onClick={() => setConfirmDisc(false)}>{t("common.cancel")}</button>
          <button className="btn btn-danger" onClick={async () => { await disconnect(purge); setConfirmDisc(false); setPurge(false); }}>{t("conn.disconnect")}</button>
        </>}>
          <p style={{ lineHeight: 1.5 }}>{t("conn.disconnectText")}</p>
          <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, fontSize: 14 }}><input type="checkbox" checked={purge} onChange={(e) => setPurge(e.target.checked)} /> {t("conn.purge")}</label>
        </Dialog>
      )}
      {confirmDel && (
        <Dialog title={mode === "demo" ? t("set.resetDemo") : t("set.deleteAccount")} onClose={() => setConfirmDel(false)} footer={<>
          <button className="btn" onClick={() => setConfirmDel(false)}>{t("common.cancel")}</button>
          <button className="btn btn-danger" disabled={mode === "real" && typed !== "ELIMINAR"} onClick={async () => {
            try {
              await deleteAccount();
              if (mode === "demo") { demoStore.reset?.(); window.location.assign("/app"); }
              else await doSignOut();
            } catch { toast(t("toast.saveError"), "warn"); }
          }}>{mode === "demo" ? t("set.resetDemo") : t("set.deleteConfirmBtn")}</button>
        </>}>
          <p style={{ lineHeight: 1.5 }}>{mode === "demo" ? t("set.resetDemoText") : t("set.deleteText")}</p>
          {mode === "real" && <Field label={t("set.typeDelete")}><input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></Field>}
        </Dialog>
      )}
    </div>
  );
}
