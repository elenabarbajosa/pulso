"use client";

import { useMemo, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Eye, EyeOff, GripVertical, SlidersHorizontal, Trash2 } from "lucide-react";
import type { PeriodPreset, Range, WidgetItem } from "@/lib/types";
import { META, PERIODS } from "@/lib/dashboard/catalog";
import type { EditorAction } from "@/lib/dashboard/editor";
import { previousRange, resolvePeriod } from "@/lib/time";
import { useApp } from "../app-provider";
import { Dialog, Field, Seg, Toggle } from "../ui";
import { COMPONENTS } from "../widgets/registry";
import { WidgetBoundary, type WidgetProps } from "../widgets/shell";

export interface ViewPeriod {
  preset: PeriodPreset;
  custom?: { from: string; to: string };
}

export function WidgetRender({ item, view, size }: { item: WidgetItem; view: ViewPeriod; size?: WidgetItem["size"] }) {
  const { today, t } = useApp();
  const meta = META.get(item.widget);
  const C = COMPONENTS[item.widget];
  const props = useMemo<WidgetProps | null>(() => {
    if (!meta) return null;
    const preset = item.period ?? view.preset;
    const range: Range = item.period
      ? resolvePeriod(item.period, today)
      : view.preset === "custom" && view.custom
        ? resolvePeriod({ preset: "custom", ...view.custom }, today)
        : resolvePeriod(view.preset === "custom" ? "30d" : view.preset, today);
    return {
      item, meta, range, prevRange: previousRange(range), preset, viz: item.viz ?? meta.defaultViz, size: size ?? item.size,
      setting: <T extends string | boolean>(key: string, def: T) => {
        const v = item.settings?.[key];
        const d = meta.settings?.find((s) => s.key === key)?.default;
        return (v ?? d ?? def) as T;
      },
    };
  }, [item, meta, view, today, size]);
  if (!meta || !C || !props) return null;
  return (
    <WidgetBoundary label={t("widget.error")} retry={t("common.retry")}>
      <C {...props} />
    </WidgetBoundary>
  );
}

function SortableCell({ item, view, edit, dispatch, onConfigure }: { item: WidgetItem; view: ViewPeriod; edit: boolean; dispatch: (a: EditorAction) => void; onConfigure: (i: WidgetItem) => void }) {
  const { t } = useApp();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: !edit });
  const name = t(`w.${item.widget}.name`);
  return (
    <div ref={setNodeRef} className={`sz-${item.size} dash-cell ${edit ? "edit-ring" : ""}`} data-size={item.size} data-widget={item.widget} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.55 : item.hidden ? 0.45 : 1, position: "relative", zIndex: isDragging ? 20 : undefined, borderRadius: "var(--radius)", minWidth: 0, minHeight: 0 }}>
      {edit && (
        <div className="no-print" style={{ position: "absolute", top: 6, right: 6, zIndex: 10, display: "flex", gap: 2, background: "var(--surface)", border: "1px solid color-mix(in srgb, var(--text) 18%, transparent)", borderRadius: 10, padding: 2, boxShadow: "0 4px 14px rgba(0,0,0,.18)" }}>
          <button ref={setActivatorNodeRef} {...attributes} {...listeners} className="btn btn-ghost btn-sm btn-icon" style={{ cursor: "grab", touchAction: "none" }} aria-label={`${t("edit.drag")}: ${name}`}><GripVertical size={16} /></button>
          <button className="btn btn-ghost btn-sm btn-icon" onClick={() => onConfigure(item)} aria-label={`${t("edit.configure")}: ${name}`}><SlidersHorizontal size={16} /></button>
          <button className="btn btn-ghost btn-sm btn-icon" onClick={() => dispatch({ type: "hide", id: item.id })} aria-label={`${item.hidden ? t("edit.show") : t("edit.hide")}: ${name}`}>{item.hidden ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          <button className="btn btn-ghost btn-sm btn-icon" onClick={() => dispatch({ type: "remove", id: item.id })} aria-label={`${t("edit.remove")}: ${name}`}><Trash2 size={16} /></button>
        </div>
      )}
      {edit && item.hidden && <span className="chip" style={{ position: "absolute", top: 10, left: 10, zIndex: 9 }}>{t("edit.hiddenBadge")}</span>}
      <div style={{ height: "100%", pointerEvents: edit ? "none" : undefined }}><WidgetRender item={item} view={view} /></div>
    </div>
  );
}

export function DashboardGrid({ items, view, edit, dispatch, mobileFrame }: { items: WidgetItem[]; view: ViewPeriod; edit: boolean; dispatch?: (a: EditorAction) => void; mobileFrame?: boolean }) {
  const { t } = useApp();
  const [cfg, setCfg] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const visible = edit ? items : items.filter((i) => !i.hidden);
  const onEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id || !dispatch) return;
    const from = items.findIndex((i) => i.id === e.active.id);
    const to = items.findIndex((i) => i.id === e.over!.id);
    dispatch({ type: "reorder", from, to });
  };
  const cfgItem = items.find((i) => i.id === cfg) ?? null;
  const grid = (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
      <SortableContext items={visible.map((i) => i.id)} strategy={rectSortingStrategy}>
        <div className="dash-grid">
          {visible.map((i) => <SortableCell key={i.id} item={i} view={view} edit={edit} dispatch={dispatch ?? (() => {})} onConfigure={(x) => setCfg(x.id)} />)}
        </div>
      </SortableContext>
    </DndContext>
  );
  return (
    <>
      {visible.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <b>{t("edit.emptyView")}</b>
          <p className="muted" style={{ marginTop: 6 }}>{t("edit.emptyViewHint")}</p>
        </div>
      ) : mobileFrame ? <div className="mobile-frame">{grid}</div> : grid}
      {cfgItem && dispatch && <ConfigDialog item={cfgItem} dispatch={dispatch} onClose={() => setCfg(null)} />}
    </>
  );
}

function ConfigDialog({ item, dispatch, onClose }: { item: WidgetItem; dispatch: (a: EditorAction) => void; onClose: () => void }) {
  const { t } = useApp();
  const meta = META.get(item.widget)!;
  return (
    <Dialog title={`${t("edit.configure")}: ${t(`w.${item.widget}.name`)}`} onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>{t("common.done")}</button>}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
        <p className="muted" style={{ fontSize: 14 }}>{t(`w.${item.widget}.desc`)}</p>
        <Field label={t("edit.size")}>
          <Seg value={item.size} label={t("edit.size")} onChange={(size) => dispatch({ type: "resize", id: item.id, size })} options={meta.sizes.map((s) => ({ value: s, label: t(`size.${s}`) }))} />
        </Field>
        {meta.viz.length > 1 && (
          <Field label={t("edit.viz")}>
            <Seg value={item.viz ?? meta.defaultViz} label={t("edit.viz")} onChange={(viz) => dispatch({ type: "viz", id: item.id, viz })} options={meta.viz.map((v) => ({ value: v, label: t(`viz.${v}`) }))} />
          </Field>
        )}
        {meta.period && (
          <Field label={t("edit.period")}>
            <select className="input" value={item.period ?? ""} onChange={(e) => dispatch({ type: "period", id: item.id, period: (e.target.value || null) as PeriodPreset | null })}>
              <option value="">{t("edit.periodInherit")}</option>
              {PERIODS.map((p) => <option key={p} value={p}>{t(`period.${p}`)}</option>)}
            </select>
          </Field>
        )}
        {meta.settings?.map((s) =>
          s.type === "toggle" ? (
            <Toggle key={s.key} label={t(`setting.${s.key}`)} checked={(item.settings?.[s.key] ?? s.default) as boolean} onChange={(v) => dispatch({ type: "setting", id: item.id, key: s.key, value: v })} />
          ) : (
            <Field key={s.key} label={t(`setting.${s.key}`)}>
              <select className="input" value={String(item.settings?.[s.key] ?? s.default)} onChange={(e) => dispatch({ type: "setting", id: item.id, key: s.key, value: e.target.value })}>
                {s.options!.map((o) => <option key={o} value={o}>{t(`m.${o}`)}</option>)}
              </select>
            </Field>
          ),
        )}
      </div>
    </Dialog>
  );
}
