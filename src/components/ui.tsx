"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Info, X } from "lucide-react";
import { useApp } from "./app-provider";

export function Dialog({ title, onClose, children, wide, footer }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const { t } = useApp();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const focusables = () => Array.from(el?.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])') ?? []).filter((x) => !x.hasAttribute("disabled"));
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const f = focusables();
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
        else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus();
    };
  }, [onClose]);
  return (
    <div className="overlay no-print" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className={`dialog rise ${wide ? "wide" : ""}`}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 12 }}>
          <h2 id={id} style={{ fontSize: 20, fontWeight: 650 }}>{title}</h2>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label={t("common.close")}><X size={18} /></button>
        </div>
        {children}
        {footer && <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18, flexWrap: "wrap" }}>{footer}</div>}
      </div>
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 14 }}>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
        style={{ width: 42, height: 24, borderRadius: 99, border: 0, padding: 2, background: checked ? "var(--accent)" : "color-mix(in srgb, var(--text) 25%, transparent)", transition: "background .15s", display: "flex", justifyContent: checked ? "flex-end" : "flex-start" }}>
        <span style={{ width: 20, height: 20, borderRadius: 99, background: "#fff", display: "block", boxShadow: "0 1px 3px rgba(0,0,0,.3)" }} />
      </button>
      <span>{label}</span>
    </label>
  );
}

/** Icono "i" con explicación metodológica (accesible por teclado) */
export function MethodInfo({ title, body }: { title: string; body: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const f = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", f);
    document.addEventListener("keydown", k);
    return () => (document.removeEventListener("mousedown", f), document.removeEventListener("keydown", k));
  }, [open]);
  return (
    <span ref={ref} style={{ position: "relative", display: "inline-flex" }}>
      <button type="button" className="btn btn-ghost btn-icon btn-sm" style={{ width: 24, minHeight: 24 }} aria-expanded={open} aria-label={title} onClick={() => setOpen((o) => !o)}>
        <Info size={14} />
      </button>
      {open && (
        <span role="note" className="card rise" style={{ position: "absolute", top: 28, right: 0, width: 280, zIndex: 30, fontSize: 13, lineHeight: 1.45, boxShadow: "0 10px 30px rgba(0,0,0,.25)", border: "1px solid color-mix(in srgb, var(--text) 15%, transparent)", textTransform: "none", letterSpacing: 0, fontWeight: 400, color: "var(--text)" }}>
          <strong style={{ display: "block", marginBottom: 4 }}>{title}</strong>
          {body}
        </span>
      )}
    </span>
  );
}

export function Empty({ text, hint }: { text: string; hint?: string }) {
  return (
    <div style={{ height: "100%", display: "grid", placeItems: "center", textAlign: "center", padding: 12 }}>
      <div>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{text}</div>
        {hint && <div className="muted" style={{ fontSize: 13, marginTop: 4, maxWidth: 320 }}>{hint}</div>}
      </div>
    </div>
  );
}

export const Skeleton = ({ h = 20, w = "100%" }: { h?: number | string; w?: number | string }) => <div className="skeleton" style={{ height: h, width: w }} aria-hidden />;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
