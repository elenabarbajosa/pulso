"use client";

import type { TemplateId } from "@/lib/types";
import { useApp } from "./app-provider";

const SW: Record<TemplateId, { bg: string; card: string; a: string; b: string; c: string; r: number; font: string }> = {
  visual: { bg: "#f2f2f7", card: "#ffffff", a: "#1f9d43", b: "#0a7aa8", c: "#c26a00", r: 14, font: "system-ui" },
  executive: { bg: "#f2f1ee", card: "#ffffff", a: "#b8400f", b: "#1f4e9c", c: "#5f5f5f", r: 5, font: "system-ui" },
  huella: { bg: "#e9eee8", card: "#f8faf6", a: "#2f7a58", b: "#1f4d3a", c: "#a9731f", r: 12, font: "Georgia, serif" },
};

function Mini({ id }: { id: TemplateId }) {
  const s = SW[id];
  return (
    <svg viewBox="0 0 160 96" width="100%" aria-hidden style={{ display: "block", borderRadius: 8 }}>
      <rect width="160" height="96" fill={s.bg} />
      {id === "visual" && (<>
        <rect x="8" y="8" width="144" height="34" rx={s.r} fill={s.card} /><circle cx="30" cy="25" r="11" fill="none" stroke={s.a} strokeWidth="5" /><circle cx="64" cy="25" r="11" fill="none" stroke={s.b} strokeWidth="5" /><circle cx="98" cy="25" r="11" fill="none" stroke={s.c} strokeWidth="5" />
        <rect x="8" y="48" width="68" height="40" rx={s.r} fill={s.card} /><rect x="84" y="48" width="68" height="40" rx={s.r} fill={s.card} /><polyline points="14,80 28,70 42,74 56,60 70,64" fill="none" stroke={s.a} strokeWidth="2.5" />
      </>)}
      {id === "executive" && (<>
        <rect x="8" y="8" width="144" height="20" rx={s.r} fill={s.card} />{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={14 + i * 28} y="13" width="20" height="4" fill={i === 0 ? s.a : s.c} opacity=".6" />)}
        <rect x="8" y="34" width="46" height="26" rx={s.r} fill={s.card} /><rect x="58" y="34" width="46" height="26" rx={s.r} fill={s.card} /><rect x="108" y="34" width="44" height="26" rx={s.r} fill={s.card} />
        <rect x="8" y="66" width="96" height="22" rx={s.r} fill={s.card} /><polyline points="12,82 30,76 48,79 66,72 100,74" fill="none" stroke={s.b} strokeWidth="2" /><rect x="108" y="66" width="44" height="22" rx={s.r} fill={s.card} />
      </>)}
      {id === "huella" && (<>
        <rect x="8" y="8" width="70" height="80" rx={s.r} fill={s.card} /><polygon points="43,22 62,34 58,60 43,70 26,58 24,34" fill={s.a} fillOpacity=".25" stroke={s.a} strokeWidth="2" />
        <rect x="84" y="8" width="68" height="80" rx={s.r} fill={s.card} />{Array.from({ length: 22 }, (_, i) => <rect key={i} x={89 + i * 2.7} y={70 - ((i * 37) % 40) - 8} width="1.8" height={((i * 37) % 40) + 8} fill={i % 7 === 3 ? s.c : s.a} />)}
      </>)}
    </svg>
  );
}

export function TemplatePicker() {
  const { prefs, setPrefs, t } = useApp();
  const ids: TemplateId[] = ["visual", "executive", "huella"];
  return (
    <div role="radiogroup" aria-label={t("tpl.label")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 14 }}>
      {ids.map((id) => {
        const on = prefs.template === id;
        return (
          <button key={id} role="radio" aria-checked={on} onClick={() => setPrefs({ template: id })} className="card" style={{ textAlign: "left", cursor: "pointer", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10, background: "var(--surface)", border: on ? "2px solid var(--accent)" : "2px solid color-mix(in srgb, var(--text) 12%, transparent)", color: "var(--text)" }}>
            <Mini id={id} />
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><strong style={{ fontSize: 16 }}>{t(`tpl.${id}`)}</strong>{on && <span className="chip chip-ok">{t("tpl.active")}</span>}</div>
              <p className="muted" style={{ fontSize: 13, margin: "4px 0 0", lineHeight: 1.45 }}>{t(`tpl.${id}.desc`)}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
