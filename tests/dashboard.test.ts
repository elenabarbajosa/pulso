import { describe, expect, it } from "vitest";
import { editorReducer, initEditor, newItem, sanitizeItems, canRedo, canUndo, type EditorState } from "@/lib/dashboard/editor";
import { applyTemplateToViews, defaultViews, restoreBuiltins, DEFAULT_VIEW_IDS } from "@/lib/dashboard/defaults";
import { CATALOG, META } from "@/lib/dashboard/catalog";
import { viewsDoc, prefs, journalEntry } from "@/lib/schemas";
import { defaultPrefs } from "@/lib/dashboard/defaults";
import type { TemplateId } from "@/lib/types";

const run = (s: EditorState, ...a: Parameters<typeof editorReducer>[1][]) => a.reduce(editorReducer, s);

describe("editor de paneles", () => {
  const base = () => initEditor([newItem("hrv", "a")!, newItem("rhr", "b")!, newItem("recovery", "c")!]);

  it("añadir, eliminar, reordenar", () => {
    let s = run(base(), { type: "add", item: newItem("strain", "d")! });
    expect(s.present.map((w) => w.id)).toEqual(["a", "b", "c", "d"]);
    s = run(s, { type: "reorder", from: 3, to: 0 });
    expect(s.present[0].id).toBe("d");
    s = run(s, { type: "remove", id: "b" });
    expect(s.present.map((w) => w.id)).toEqual(["d", "a", "c"]);
  });
  it("deshacer y rehacer, y una nueva acción borra el futuro", () => {
    let s = run(base(), { type: "remove", id: "a" }, { type: "remove", id: "b" });
    expect(s.present).toHaveLength(1);
    s = run(s, { type: "undo" });
    expect(s.present.map((w) => w.id)).toEqual(["b", "c"]);
    expect(canRedo(s)).toBe(true);
    s = run(s, { type: "redo" });
    expect(s.present).toHaveLength(1);
    s = run(s, { type: "undo" }, { type: "add", item: newItem("spo2", "z")! });
    expect(canRedo(s)).toBe(false);
    expect(canUndo(s)).toBe(true);
  });
  it("solo permite tamaños y visualizaciones válidas del widget", () => {
    let s = run(base(), { type: "resize", id: "a", size: "XL" });
    expect(s.present[0].size).not.toBe("XL"); // hrv no admite XL
    s = run(s, { type: "resize", id: "a", size: "L" }, { type: "viz", id: "a", viz: "line" }, { type: "viz", id: "a", viz: "inexistente" });
    expect(s.present[0]).toMatchObject({ size: "L", viz: "line" });
  });
  it("ocultar, periodo y ajustes", () => {
    const s = run(base(), { type: "hide", id: "a" }, { type: "period", id: "a", period: "7d" }, { type: "setting", id: "a", key: "baseline", value: false });
    expect(s.present[0]).toMatchObject({ hidden: true, period: "7d", settings: { baseline: false } });
  });
  it("sanitizeItems descarta widgets desconocidos y repara tamaños", () => {
    const out = sanitizeItems([{ id: "x", widget: "no-existe", size: "S" }, { id: "y", widget: "hrv", size: "XL", viz: "zzz" }, { id: "y", widget: "rhr", size: "S" }]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ size: "M", viz: "band" });
  });
});

describe("plantillas y vistas por defecto", () => {
  const templates: TemplateId[] = ["visual", "executive", "huella"];
  it("todas las vistas usan widgets del catálogo con tamaños/viz válidos", () => {
    for (const t of templates)
      for (const v of defaultViews(t)) {
        expect(v.desktop.length).toBeGreaterThan(3);
        for (const w of v.desktop) {
          const m = META.get(w.widget);
          expect(m, `${t}/${v.id}/${w.widget}`).toBeTruthy();
          expect(m!.sizes).toContain(w.size);
          if (w.viz) expect(m!.viz).toContain(w.viz);
        }
        expect(new Set(v.desktop.map((w) => w.id)).size).toBe(v.desktop.length);
      }
  });
  it("las cinco vistas por defecto existen", () => {
    expect(defaultViews("visual").map((v) => v.id)).toEqual([...DEFAULT_VIEW_IDS]);
  });
  it("cambiar de plantilla conserva las vistas personalizadas y regenera solo las intactas", () => {
    const views = defaultViews("visual");
    views[0] = { ...views[0], touched: true, desktop: views[0].desktop.slice(0, 2) };
    const custom = { ...views[1], id: "mi-vista", name: "Mi vista", builtin: false, touched: true };
    const next = applyTemplateToViews([...views, custom], "huella");
    expect(next[0].desktop).toHaveLength(2); // tocada: intacta
    expect(next[1].desktop).toEqual(defaultViews("huella")[1].desktop); // sin tocar: nueva plantilla
    expect(next.at(-1)).toEqual(custom);
    expect(restoreBuiltins(next, "visual").at(-1)).toEqual(custom);
    expect(restoreBuiltins(next, "visual")[0].touched).toBe(false);
  });
  it("las plantillas difieren (no son la misma app tres veces)", () => {
    expect(defaultViews("visual")[0].desktop.map((w) => w.widget)).not.toEqual(defaultViews("executive")[0].desktop.map((w) => w.widget));
    expect(defaultViews("huella")[0].desktop.some((w) => w.widget === "huella-radar")).toBe(true);
  });
  it("catálogo: ids únicos, viz por defecto incluida, tamaño por defecto permitido", () => {
    expect(new Set(CATALOG.map((m) => m.id)).size).toBe(CATALOG.length);
    for (const m of CATALOG) {
      expect(m.viz).toContain(m.defaultViz);
      expect(m.sizes).toContain(m.defaultSize);
    }
  });
});

describe("validación de entradas", () => {
  it("vistas y preferencias por defecto son válidas", () => {
    expect(viewsDoc.safeParse({ views: defaultViews("executive") }).success).toBe(true);
    expect(prefs.safeParse(defaultPrefs()).success).toBe(true);
  });
  it("rechaza zona horaria, plantilla y tamaños inválidos", () => {
    expect(prefs.safeParse(defaultPrefs({ tz: "Marte/Olimpo" })).success).toBe(false);
    expect(prefs.safeParse({ ...defaultPrefs(), template: "x" }).success).toBe(false);
    const v = defaultViews("visual");
    v[0].desktop[0] = { ...v[0].desktop[0], size: "XXL" as never };
    expect(viewsDoc.safeParse({ views: v }).success).toBe(false);
  });
  it("diario: límites y formato de fecha", () => {
    const ok = { date: "2026-12-01", alcohol: false, caffeine: 2, stress: 3, city: null, note: "", tags: [] };
    expect(journalEntry.safeParse(ok).success).toBe(true);
    expect(journalEntry.safeParse({ ...ok, date: "01/12/2026" }).success).toBe(false);
    expect(journalEntry.safeParse({ ...ok, stress: 9 }).success).toBe(false);
    expect(journalEntry.safeParse({ ...ok, note: "x".repeat(1001) }).success).toBe(false);
  });
});
