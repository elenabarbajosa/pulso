"use client";

import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import type { WidgetItem } from "@/lib/types";
import { CATALOG, CATEGORIES, SIZE_GRID, type Category } from "@/lib/dashboard/catalog";
import { useApp } from "../app-provider";
import { Dialog } from "../ui";
import { WidgetRender } from "./grid";

function Preview({ widget }: { widget: string }) {
  const meta = CATALOG.find((m) => m.id === widget)!;
  const g = SIZE_GRID[meta.defaultSize];
  const w = (g.w / 12) * 1000 - 16;
  const h = g.h * 96 + (g.h - 1) * 16;
  const s = Math.min(300 / w, 150 / h);
  const item: WidgetItem = { id: `preview:${widget}`, widget, size: meta.defaultSize, viz: meta.defaultViz };
  return (
    <div aria-hidden style={{ height: 150, overflow: "hidden", position: "relative", borderRadius: 10, background: "var(--bg)", display: "grid", placeItems: "center" }}>
      <div style={{ width: w * s, height: h * s, position: "relative" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, transform: `scale(${s})`, transformOrigin: "top left", pointerEvents: "none" }}>
          <WidgetRender item={item} view={{ preset: "30d" }} />
        </div>
      </div>
    </div>
  );
}

export function WidgetLibrary({ onAdd, onClose }: { onAdd: (widget: string) => void; onClose: () => void }) {
  const { t } = useApp();
  const [cat, setCat] = useState<Category>("recovery");
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (needle) return CATALOG.filter((m) => `${t(`w.${m.id}.name`)} ${t(`w.${m.id}.desc`)}`.toLowerCase().includes(needle));
    return CATALOG.filter((m) => m.category === cat);
  }, [q, cat, t]);
  return (
    <Dialog wide title={t("lib.title")} onClose={onClose}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14 }}>
        <div style={{ position: "relative" }}>
          <Search size={16} style={{ position: "absolute", left: 12, top: 12, color: "var(--muted)" }} aria-hidden />
          <input className="input" style={{ paddingLeft: 36 }} type="search" placeholder={t("lib.search")} aria-label={t("lib.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {!q && (
          <div className="seg" role="tablist" aria-label={t("lib.categories")} style={{ flexWrap: "wrap" }}>
            {CATEGORIES.map((c) => <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)}>{t(`cat.${c}`)}</button>)}
          </div>
        )}
        {list.length === 0 && <p className="muted">{t("lib.none")}</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14 }}>
          {list.map((m) => (
            <div key={m.id} className="card" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10, background: "var(--surface2)", boxShadow: "none" }}>
              <Preview widget={m.id} />
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "start" }}>
                  <strong style={{ fontSize: 15 }}>{t(`w.${m.id}.name`)}</strong>
                  <button className="btn btn-primary btn-sm" onClick={() => onAdd(m.id)}><Plus size={14} /> {t("lib.add")}</button>
                </div>
                <p className="muted" style={{ fontSize: 13, margin: "4px 0 8px" }}>{t(`w.${m.id}.desc`)}</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span className="chip">{m.sizes.map((s) => s).join(" · ")}</span>
                  {m.viz.length > 1 && <span className="chip">{m.viz.map((v) => t(`viz.${v}`)).join(" · ")}</span>}
                  {m.composite && <span className="chip chip-warn">{t("lib.composite")}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
