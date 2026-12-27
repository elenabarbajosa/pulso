"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, BarChart3, FileText, FlaskConical, HeartPulse, LayoutDashboard, Moon, MoreHorizontal, Plane, RefreshCw, Settings, Zap } from "lucide-react";
import { useApp } from "./app-provider";
import { Skeleton } from "./ui";
import { dmy } from "@/lib/format";

const NAV = [
  { href: "/app", key: "nav.overview", icon: LayoutDashboard },
  { href: "/app/recovery", key: "nav.recovery", icon: HeartPulse },
  { href: "/app/sleep", key: "nav.sleep", icon: Moon },
  { href: "/app/activity", key: "nav.activity", icon: Zap },
  { href: "/app/health", key: "nav.health", icon: Activity },
  { href: "/app/analytics", key: "nav.analytics", icon: BarChart3 },
  { href: "/app/lifestyle", key: "nav.lifestyle", icon: Plane },
  { href: "/app/reports", key: "nav.reports", icon: FileText },
  { href: "/app/settings", key: "nav.settings", icon: Settings },
] as const;
const MOBILE_MAIN = ["/app", "/app/recovery", "/app/sleep", "/app/activity"];

export function Shell({ children }: { children: ReactNode }) {
  const { ready, error, prefs, t, mode, connection, syncing, syncNow } = useApp();
  const path = usePathname();
  const router = useRouter();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  useEffect(() => {
    if (ready && !prefs.onboarded && path !== "/app/onboarding") router.replace("/app/onboarding");
  }, [ready, prefs.onboarded, path, router]);

  const isActive = (href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

  if (error)
    return (
      <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 20 }}>
        <div className="card" role="alert" style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: 20 }}>{t("app.loadError")}</h1>
          <p className="muted" style={{ margin: "8px 0 14px" }}>{error}</p>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>{t("common.retry")}</button>
        </div>
      </main>
    );

  return (
    <div style={{ minHeight: "100dvh", display: "grid", gridTemplateColumns: "var(--side, 232px) minmax(0,1fr)" }} className="shell">
      <style>{`
        .shell{--side:232px}
        .side{position:sticky;top:0;height:100dvh;padding:18px 12px;display:flex;flex-direction:column;gap:4px;border-right:1px solid var(--border);overflow:auto}
        .navlink{display:flex;align-items:center;gap:12px;min-height:42px;padding:0 12px;border-radius:calc(var(--radius)*.55);color:var(--muted);font-size:14.5px;font-weight:500}
        .navlink:hover{background:var(--surface2);color:var(--text)}
        .navlink[aria-current="page"]{background:var(--surface);color:var(--text);box-shadow:var(--shadow);font-weight:600}
        html[data-tpl="executive"] .navlink[aria-current="page"]{border-left:3px solid var(--accent);border-radius:4px}
        .bottom{display:none}
        @media (max-width:1023px){.shell{grid-template-columns:minmax(0,1fr)!important}.side{display:none}.bottom{display:flex}}
        main.content{padding:24px 28px 40px;max-width:1500px;width:100%;margin-inline:auto}
        @media (max-width:639px){main.content{padding:16px 14px calc(96px + env(safe-area-inset-bottom))}}
      `}</style>
      <aside className="side no-print" aria-label={t("nav.label")}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 10px 16px" }}>
          <span style={{ width: 32, height: 32, borderRadius: 10, background: "var(--accent)", color: "var(--accent-fg)", display: "grid", placeItems: "center" }}><Activity size={19} /></span>
          <span className="head" style={{ fontSize: 20, fontWeight: 700 }}>Pulso</span>
        </div>
        <nav style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2 }}>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="navlink" aria-current={isActive(n.href) ? "page" : undefined}><n.icon size={18} /> {t(n.key)}</Link>
          ))}
        </nav>
        <div style={{ marginTop: "auto", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8, padding: 6 }}>
          <SyncStatus />
        </div>
      </aside>

      <div style={{ minWidth: 0 }}>
        {mode === "demo" && (
          <div className="no-print" role="status" style={{ background: "color-mix(in srgb, var(--warn) 18%, var(--surface))", borderBottom: "1px solid color-mix(in srgb, var(--warn) 40%, transparent)", padding: "8px 16px", fontSize: 13, display: "flex", gap: 10, alignItems: "center", justifyContent: "center", flexWrap: "wrap" }}>
            <FlaskConical size={15} /> <b>{t("demo.banner")}</b> {t("demo.bannerText")}
            <button className="btn btn-sm" onClick={async () => { await fetch("/api/demo", { method: "DELETE" }); window.location.assign("/login"); }}>{t("demo.exit")}</button>
          </div>
        )}
        <main className="content">
          {!ready ? <Loading /> : children}
        </main>
      </div>

      <nav className="bottom no-print" aria-label={t("nav.label")} style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 40, background: "var(--surface)", borderTop: "1px solid color-mix(in srgb, var(--text) 12%, transparent)", justifyContent: "space-around", padding: "6px 4px calc(6px + env(safe-area-inset-bottom))" }}>
        {NAV.filter((n) => MOBILE_MAIN.includes(n.href)).map((n) => (
          <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined} style={{ display: "grid", justifyItems: "center", gap: 2, fontSize: 11, padding: "4px 10px", color: isActive(n.href) ? "var(--accent)" : "var(--muted)", fontWeight: 600 }}><n.icon size={22} />{t(n.key)}</Link>
        ))}
        <button onClick={() => setMore((m) => !m)} aria-expanded={more} style={{ display: "grid", justifyItems: "center", gap: 2, fontSize: 11, padding: "4px 10px", color: more ? "var(--accent)" : "var(--muted)", fontWeight: 600, background: "none", border: 0 }}><MoreHorizontal size={22} />{t("nav.more")}</button>
        {more && (
          <div className="card rise" style={{ position: "absolute", bottom: "100%", right: 8, marginBottom: 8, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2, minWidth: 220, boxShadow: "0 10px 30px rgba(0,0,0,.3)", border: "1px solid color-mix(in srgb, var(--text) 14%, transparent)" }}>
            {NAV.filter((n) => !MOBILE_MAIN.includes(n.href)).map((n) => <Link key={n.href} href={n.href} className="navlink" aria-current={isActive(n.href) ? "page" : undefined}><n.icon size={18} /> {t(n.key)}</Link>)}
            <div style={{ padding: 8 }}><SyncStatus /></div>
          </div>
        )}
      </nav>
    </div>
  );
}

function Loading() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }} aria-busy="true" aria-live="polite">
      <Skeleton h={34} w={260} />
      <div className="dash-grid">
        {["sz-S", "sz-S", "sz-S", "sz-S", "sz-M", "sz-M"].map((c, i) => <div key={i} className={c}><div className="skeleton" style={{ height: "100%", borderRadius: "var(--radius)" }} /></div>)}
      </div>
    </div>
  );
}

export function SyncStatus() {
  const { t, mode, connection, syncing, syncNow, caps, whoopAvailable } = useApp();
  const router = useRouter();
  if (mode === "demo") return <div className="muted" style={{ fontSize: 12 }}><FlaskConical size={12} style={{ verticalAlign: "-2px" }} /> {t("demo.dataLabel")}</div>;
  if (connection.state === "disconnected")
    return (
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6, fontSize: 12 }}>
        <span className="muted">{t("conn.none")}</span>
        <button className="btn btn-sm" onClick={() => router.push("/app/settings#whoop")}>{whoopAvailable || caps.whoop ? t("conn.connect") : t("conn.howto")}</button>
      </div>
    );
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6, fontSize: 12 }}>
      <span className={`chip ${connection.state === "connected" && connection.lastSyncOk !== false ? "chip-ok" : "chip-warn"}`} style={{ justifySelf: "start" }}>WHOOP · {connection.state === "needs_reconnect" ? t("conn.reconnect") : connection.lastSyncOk === false ? t("conn.error") : t("conn.ok")}</span>
      <span className="muted">{connection.lastSyncAt ? `${t("conn.last")} ${dmy(connection.lastSyncAt.slice(0, 10))} ${new Date(connection.lastSyncAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}` : t("conn.never")}</span>
      <button className="btn btn-sm" onClick={() => void syncNow()} disabled={syncing}><RefreshCw size={13} className={syncing ? "spin" : ""} /> {syncing ? t("conn.syncing") : t("conn.sync")}</button>
      <style>{`.spin{animation:sp 1s linear infinite}@keyframes sp{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

