// Estado del editor de paneles: reductor puro con historial (deshacer/rehacer).
import type { PeriodPreset, SizeId, WidgetItem } from "../types";
import { META } from "./catalog";

export interface EditorState {
  past: WidgetItem[][];
  present: WidgetItem[];
  future: WidgetItem[][];
}

export type EditorAction =
  | { type: "load"; items: WidgetItem[] }
  | { type: "replace"; items: WidgetItem[] }
  | { type: "reorder"; from: number; to: number }
  | { type: "add"; item: WidgetItem; at?: number }
  | { type: "remove"; id: string }
  | { type: "resize"; id: string; size: SizeId }
  | { type: "viz"; id: string; viz: string }
  | { type: "period"; id: string; period: PeriodPreset | null }
  | { type: "setting"; id: string; key: string; value: string | number | boolean }
  | { type: "hide"; id: string }
  | { type: "undo" }
  | { type: "redo" };

const LIMIT = 50;

export const initEditor = (items: WidgetItem[]): EditorState => ({ past: [], present: items, future: [] });

const commit = (s: EditorState, next: WidgetItem[]): EditorState =>
  next === s.present ? s : { past: [...s.past, s.present].slice(-LIMIT), present: next, future: [] };

const map = (items: WidgetItem[], id: string, f: (w: WidgetItem) => WidgetItem) => items.map((w) => (w.id === id ? f(w) : w));

export function editorReducer(s: EditorState, a: EditorAction): EditorState {
  switch (a.type) {
    case "load":
      return initEditor(a.items);
    case "replace":
      return commit(s, a.items);
    case "reorder": {
      if (a.from === a.to || a.from < 0 || a.to < 0 || a.from >= s.present.length || a.to >= s.present.length) return s;
      const next = [...s.present];
      const [m] = next.splice(a.from, 1);
      next.splice(a.to, 0, m);
      return commit(s, next);
    }
    case "add": {
      const next = [...s.present];
      next.splice(a.at ?? next.length, 0, a.item);
      return commit(s, next);
    }
    case "remove":
      return commit(s, s.present.filter((w) => w.id !== a.id));
    case "resize": {
      const w = s.present.find((x) => x.id === a.id);
      if (!w || w.size === a.size || !META.get(w.widget)?.sizes.includes(a.size)) return s;
      return commit(s, map(s.present, a.id, (x) => ({ ...x, size: a.size })));
    }
    case "viz": {
      const w = s.present.find((x) => x.id === a.id);
      if (!w || w.viz === a.viz || !META.get(w.widget)?.viz.includes(a.viz)) return s;
      return commit(s, map(s.present, a.id, (x) => ({ ...x, viz: a.viz })));
    }
    case "period":
      return commit(s, map(s.present, a.id, (x) => ({ ...x, period: a.period })));
    case "setting":
      return commit(s, map(s.present, a.id, (x) => ({ ...x, settings: { ...(x.settings ?? {}), [a.key]: a.value } })));
    case "hide":
      return commit(s, map(s.present, a.id, (x) => ({ ...x, hidden: !x.hidden })));
    case "undo": {
      if (!s.past.length) return s;
      const prev = s.past[s.past.length - 1];
      return { past: s.past.slice(0, -1), present: prev, future: [s.present, ...s.future] };
    }
    case "redo": {
      if (!s.future.length) return s;
      const [n, ...rest] = s.future;
      return { past: [...s.past, s.present], present: n, future: rest };
    }
  }
}

export function newItem(widget: string, id: string): WidgetItem | null {
  const m = META.get(widget);
  if (!m) return null;
  return { id, widget, size: m.defaultSize, viz: m.defaultViz };
}

export const canUndo = (s: EditorState) => s.past.length > 0;
export const canRedo = (s: EditorState) => s.future.length > 0;
export const isDirty = (s: EditorState, original: WidgetItem[]) => JSON.stringify(s.present) !== JSON.stringify(original);

/** Normaliza una vista guardada: descarta widgets desconocidos y corrige tamaños/visualizaciones no válidos. */
export function sanitizeItems(items: WidgetItem[]): WidgetItem[] {
  const seen = new Set<string>();
  const out: WidgetItem[] = [];
  for (const w of items) {
    const m = META.get(w.widget);
    if (!m || seen.has(w.id)) continue;
    seen.add(w.id);
    out.push({
      ...w,
      size: m.sizes.includes(w.size) ? w.size : m.defaultSize,
      viz: w.viz && m.viz.includes(w.viz) ? w.viz : m.defaultViz,
    });
  }
  return out;
}
