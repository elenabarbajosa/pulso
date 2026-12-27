"use client";

import { Suspense, useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, Check, Copy, LayoutGrid, Pencil, Plus, Redo2, RotateCcw, Star, Trash2, Undo2, X } from "lucide-react";
import type { PeriodPreset, ViewDef, WidgetItem } from "@/lib/types";
import { canRedo, canUndo, editorReducer, initEditor, isDirty, newItem } from "@/lib/dashboard/editor";
import { defaultView, DEFAULT_VIEW_IDS, restoreBuiltins } from "@/lib/dashboard/defaults";
import { useApp } from "../app-provider";
import { Dialog, Field, Seg } from "../ui";
import { PeriodPicker } from "../period-picker";
import { DashboardGrid } from "./grid";
import { WidgetLibrary } from "./library";

const rid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function useMediaQuery(q: string) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(q);
    setM(mq.matches);
    const f = () => setM(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [q]);
  return m;
}

/** Usa la vista activa de la URL (?v=) o la predeterminada. */
export function useActiveView() {
  const { views, prefs } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const id = params.get("v") ?? prefs.defaultViewId;
  const active = views.find((v) => v.id === id) ?? views.find((v) => v.id === prefs.defaultViewId) ?? views[0];
  const select = useCallback((vid: string) => router.replace(`${pathname}?v=${encodeURIComponent(vid)}`, { scroll: false }), [router, pathname]);
  return { active, select };
}

export function DashboardView() {
  return (
    <Suspense fallback={null}>
      <DashboardInner />
    </Suspense>
  );
}

function DashboardInner() {
  const { views, setViews, prefs, setPrefs, t, toast } = useApp();
  const { active, select } = useActiveView();
  const isMobile = useMediaQuery("(max-width: 639px)");
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<"desktop" | "mobile">("desktop");
  const [draft, setDraft] = useState<{ desktop: WidgetItem[]; mobile: WidgetItem[] | null }>({ desktop: [], mobile: null });
  const [ed, dispatch] = useReducer(editorReducer, initEditor([]));
  const [lib, setLib] = useState(false);
  const [manage, setManage] = useState(false);

  const original = target === "desktop" ? active.desktop : active.mobile ?? active.desktop;
  const dirty = editing && (isDirty(ed, original) || (target === "mobile" ? JSON.stringify(draft.desktop) !== JSON.stringify(active.desktop) : draft.mobile !== null && JSON.stringify(draft.mobile) !== JSON.stringify(active.mobile)));

  useEffect(() => {
    if (!dirty) return;
    const f = (e: BeforeUnloadEvent) => (e.preventDefault(), (e.returnValue = ""));
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [dirty]);

  // Al cambiar de vista salimos del modo edición
  useEffect(() => setEditing(false), [active.id]);

  const startEdit = () => {
    setDraft({ desktop: active.desktop, mobile: active.mobile });
    setTarget("desktop");
    dispatch({ type: "load", items: active.desktop });
    setEditing(true);
  };
  const switchTarget = (next: "desktop" | "mobile") => {
    if (next === target) return;
    const d = { ...draft, [target]: ed.present } as typeof draft;
    const items = next === "desktop" ? d.desktop : d.mobile ?? d.desktop;
    setDraft(d);
    setTarget(next);
    dispatch({ type: "load", items });
  };
  const save = () => {
    const d = { ...draft, [target]: ed.present } as typeof draft;
    setViews(views.map((v) => (v.id === active.id ? { ...v, desktop: d.desktop, mobile: prefs.mobileMode === "custom" ? d.mobile : v.mobile, touched: true } : v)));
    setEditing(false);
    toast(t("edit.saved"));
  };
  const cancel = () => setEditing(false);
  const patchView = (patch: Partial<ViewDef>) => setViews(views.map((v) => (v.id === active.id ? { ...v, ...patch } : v)));

  const items = editing ? ed.present : prefs.mobileMode === "custom" && isMobile && active.mobile ? active.mobile : active.desktop;
  const vp = { preset: active.period, custom: active.custom };
  const viewName = active.nameKey ? t(active.nameKey) : active.name;
  const builtinIdx = (DEFAULT_VIEW_IDS as readonly string[]).includes(active.id);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
      <div className="no-print" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <div className="seg" role="tablist" aria-label={t("views.label")} style={{ overflowX: "auto", maxWidth: "100%" }}>
          {views.map((v) => (
            <button key={v.id} role="tab" aria-selected={v.id === active.id} style={{ whiteSpace: "nowrap" }} onClick={() => select(v.id)}>
              {v.id === prefs.defaultViewId && <Star size={12} style={{ marginRight: 4, verticalAlign: "-1px" }} aria-label={t("views.default")} />}
              {v.nameKey ? t(v.nameKey) : v.name}
            </button>
          ))}
        </div>
        <button className="btn btn-sm" onClick={() => setManage(true)}><LayoutGrid size={14} /> {t("views.manage")}</button>
      </div>

      <div className="no-print" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <h1 style={{ fontSize: 26, fontWeight: 650, margin: 0 }}>{viewName}</h1>
          {editing && <span className="chip chip-warn">{t("edit.mode")}</span>}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <PeriodPicker value={{ preset: active.period, custom: active.custom }} onChange={(p) => patchView({ period: p.preset as PeriodPreset, custom: p.custom })} compact={isMobile} />
          {!editing && <button className="btn" onClick={startEdit}><Pencil size={15} /> {t("edit.start")}</button>}
        </div>
      </div>

      {editing && (
        <div className="card no-print" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", position: "sticky", top: 8, zIndex: 25, padding: 10, border: "1px solid color-mix(in srgb, var(--accent) 50%, transparent)" }} role="toolbar" aria-label={t("edit.toolbar")}>
          <button className="btn btn-primary btn-sm" onClick={() => setLib(true)}><Plus size={15} /> {t("edit.addWidget")}</button>
          <button className="btn btn-sm btn-icon" onClick={() => dispatch({ type: "undo" })} disabled={!canUndo(ed)} aria-label={t("edit.undo")} title={t("edit.undo")}><Undo2 size={16} /></button>
          <button className="btn btn-sm btn-icon" onClick={() => dispatch({ type: "redo" })} disabled={!canRedo(ed)} aria-label={t("edit.redo")} title={t("edit.redo")}><Redo2 size={16} /></button>
          {builtinIdx && active.builtin && (
            <button className="btn btn-sm" onClick={() => { if (window.confirm(t("edit.restoreConfirm"))) dispatch({ type: "replace", items: defaultView(active.id as (typeof DEFAULT_VIEW_IDS)[number], prefs.template).desktop }); }}><RotateCcw size={14} /> {t("edit.restore")}</button>
          )}
          <span style={{ flex: 1 }} />
          <Seg value={prefs.mobileMode} label={t("edit.mobileMode")} onChange={(m) => setPrefs({ mobileMode: m })} options={[{ value: "auto", label: t("edit.mobileAuto") }, { value: "custom", label: t("edit.mobileCustom") }]} />
          {prefs.mobileMode === "custom" && <Seg value={target} label={t("edit.target")} onChange={switchTarget} options={[{ value: "desktop", label: t("edit.desktop") }, { value: "mobile", label: t("edit.mobile") }]} />}
          <button className="btn btn-sm" onClick={cancel}><X size={14} /> {t("common.cancel")}</button>
          <button className="btn btn-primary btn-sm" onClick={save}><Check size={14} /> {t("common.save")}</button>
        </div>
      )}

      <DashboardGrid items={items} view={vp} edit={editing} dispatch={dispatch} mobileFrame={editing && target === "mobile"} />

      {lib && (
        <WidgetLibrary onClose={() => setLib(false)} onAdd={(w) => {
          const it = newItem(w, `${w}:${rid()}`);
          if (it) dispatch({ type: "add", item: it });
          toast(t("lib.added", { name: t(`w.${w}.name`) }));
        }} />
      )}
      {manage && <ManageViews onClose={() => setManage(false)} onSelect={select} onCreateEdit={(id) => { select(id); setTimeout(() => startEditFor(id), 50); }} />}
    </div>
  );

  function startEditFor(id: string) {
    const v = views.find((x) => x.id === id);
    if (!v) return;
    setDraft({ desktop: v.desktop, mobile: v.mobile });
    dispatch({ type: "load", items: v.desktop });
    setTarget("desktop");
    setEditing(true);
  }
}

function ManageViews({ onClose, onSelect, onCreateEdit }: { onClose: () => void; onSelect: (id: string) => void; onCreateEdit: (id: string) => void }) {
  const { views, setViews, prefs, setPrefs, t, toast } = useApp();
  const [name, setName] = useState("");
  const [from, setFrom] = useState<string>("");
  const [renaming, setRenaming] = useState<{ id: string; v: string } | null>(null);

  const create = () => {
    const n = name.trim();
    if (!n) return;
    const src = views.find((v) => v.id === from);
    const nv: ViewDef = { id: `v-${rid()}`, name: n.slice(0, 60), builtin: false, touched: true, period: src?.period ?? "30d", custom: src?.custom, desktop: src ? src.desktop.map((w) => ({ ...w, id: `${w.widget}:${rid()}` })) : [], mobile: null };
    setViews([...views, nv]);
    setName("");
    onClose();
    if (src) onSelect(nv.id);
    else onCreateEdit(nv.id);
  };
  const duplicate = (v: ViewDef) => {
    const nv: ViewDef = { ...v, id: `v-${rid()}`, name: `${v.nameKey ? t(v.nameKey) : v.name} (${t("views.copy")})`.slice(0, 60), nameKey: undefined, builtin: false, touched: true, desktop: v.desktop.map((w) => ({ ...w, id: `${w.widget}:${rid()}` })), mobile: v.mobile?.map((w) => ({ ...w, id: `${w.widget}:${rid()}` })) ?? null };
    setViews([...views, nv]);
    toast(t("views.duplicated"));
  };
  const remove = (v: ViewDef) => {
    if (views.length <= 1) return;
    if (!window.confirm(t("views.deleteConfirm", { name: v.nameKey ? t(v.nameKey) : v.name }))) return;
    const rest = views.filter((x) => x.id !== v.id);
    setViews(rest);
    if (prefs.defaultViewId === v.id) setPrefs({ defaultViewId: rest[0].id });
    onSelect(rest.find((x) => x.id === prefs.defaultViewId)?.id ?? rest[0].id);
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= views.length) return;
    const next = [...views];
    [next[i], next[j]] = [next[j], next[i]];
    setViews(next);
  };
  const rename = () => {
    if (!renaming) return;
    const n = renaming.v.trim();
    if (n) setViews(views.map((v) => (v.id === renaming.id ? { ...v, name: n.slice(0, 60), nameKey: undefined } : v)));
    setRenaming(null);
  };
  return (
    <Dialog title={t("views.manage")} onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>{t("common.done")}</button>}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 18 }}>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 8 }}>
          {views.map((v, i) => (
            <li key={v.id} className="card" style={{ display: "flex", gap: 6, alignItems: "center", padding: 10, background: "var(--surface2)", boxShadow: "none", flexWrap: "wrap" }}>
              {renaming?.id === v.id ? (
                <input className="input" style={{ flex: 1, minWidth: 140 }} autoFocus maxLength={60} value={renaming.v} onChange={(e) => setRenaming({ id: v.id, v: e.target.value })} onKeyDown={(e) => e.key === "Enter" && rename()} onBlur={rename} aria-label={t("views.rename")} />
              ) : (
                <button className="btn btn-ghost" style={{ flex: 1, justifyContent: "flex-start", minWidth: 120 }} onClick={() => { onSelect(v.id); onClose(); }}>{v.nameKey ? t(v.nameKey) : v.name}{v.id === prefs.defaultViewId && <span className="chip chip-ok">{t("views.default")}</span>}</button>
              )}
              <button className="btn btn-sm btn-icon btn-ghost" aria-label={t("views.up")} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></button>
              <button className="btn btn-sm btn-icon btn-ghost" aria-label={t("views.down")} disabled={i === views.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></button>
              <button className="btn btn-sm btn-icon btn-ghost" aria-label={t("views.setDefault")} title={t("views.setDefault")} onClick={() => setPrefs({ defaultViewId: v.id })}><Star size={14} fill={v.id === prefs.defaultViewId ? "currentColor" : "none"} /></button>
              <button className="btn btn-sm btn-icon btn-ghost" aria-label={t("views.rename")} title={t("views.rename")} onClick={() => setRenaming({ id: v.id, v: v.nameKey ? t(v.nameKey) : v.name })}><Pencil size={14} /></button>
              <button className="btn btn-sm btn-icon btn-ghost" aria-label={t("views.duplicate")} title={t("views.duplicate")} onClick={() => duplicate(v)}><Copy size={14} /></button>
              <button className="btn btn-sm btn-icon btn-ghost" aria-label={t("views.delete")} title={t("views.delete")} disabled={views.length <= 1} onClick={() => remove(v)}><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10 }}>
          <strong>{t("views.new")}</strong>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8, alignItems: "end" }}>
            <Field label={t("views.name")}><input className="input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} /></Field>
            <Field label={t("views.startFrom")}>
              <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
                <option value="">{t("views.blank")}</option>
                {views.map((v) => <option key={v.id} value={v.id}>{v.nameKey ? t(v.nameKey) : v.name}</option>)}
              </select>
            </Field>
            <button className="btn btn-primary" disabled={!name.trim()} onClick={create}><Plus size={15} /> {t("common.create")}</button>
          </div>
        </div>
        <button className="btn btn-danger btn-sm" style={{ justifySelf: "start" }} onClick={() => { if (window.confirm(t("views.restoreConfirm"))) { setViews(restoreBuiltins(views, prefs.template)); toast(t("views.restored")); } }}><RotateCcw size={14} /> {t("views.restoreAll")}</button>
      </div>
    </Dialog>
  );
}
