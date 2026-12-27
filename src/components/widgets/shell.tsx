"use client";

import { Component, type ReactNode } from "react";
import type { PeriodPreset, Range, SizeId, WidgetItem } from "@/lib/types";
import type { WidgetMeta } from "@/lib/dashboard/catalog";
import { useApp } from "../app-provider";
import { MethodInfo } from "../ui";

export interface WidgetProps {
  item: WidgetItem;
  meta: WidgetMeta;
  range: Range;
  prevRange: Range;
  preset: PeriodPreset;
  viz: string;
  size: SizeId;
  setting: <T extends string | boolean>(key: string, def: T) => T;
}

export function WidgetShell({ meta, children, right, pad = true }: { meta: WidgetMeta; children: ReactNode; right?: ReactNode; pad?: boolean }) {
  const { t } = useApp();
  const method = t(`w.${meta.id}.method`);
  const hasMethod = method !== `w.${meta.id}.method`;
  return (
    <section className="card rise widget-card" aria-label={t(`w.${meta.id}.name`)} style={{ height: "100%", minHeight: 0, display: "flex", flexDirection: "column", gap: 10, overflow: "hidden", padding: pad ? undefined : 0 }}>
      <header className="widget-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 24, padding: pad ? 0 : "var(--pad) var(--pad) 0" }}>
        <h3 className="tile-title widget-title" style={{ fontFamily: "var(--font-body)", margin: 0 }}>{t(`w.${meta.id}.name`)}</h3>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          {right}
          {(hasMethod || meta.composite) && <MethodInfo title={t("common.method")} body={hasMethod ? method : t("common.compositeNote")} />}
        </span>
      </header>
      <div className="widget-body" style={{ flex: 1, minHeight: 0, padding: pad ? 0 : "0 var(--pad) var(--pad)" }}>{children}</div>
    </section>
  );
}

export class WidgetBoundary extends Component<{ children: ReactNode; label: string; retry: string }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  componentDidCatch(e: unknown) {
    console.error("[widget]", e instanceof Error ? e.message : "error");
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="card" role="alert" style={{ height: "100%", display: "grid", placeItems: "center", textAlign: "center" }}>
        <div>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{this.props.label}</div>
          <button className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => this.setState({ err: false })}>{this.props.retry}</button>
        </div>
      </div>
    );
  }
}
