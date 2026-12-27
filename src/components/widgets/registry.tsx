"use client";

import type { ComponentType } from "react";
import type { MetricKey } from "@/lib/types";
import { CATALOG } from "@/lib/dashboard/catalog";
import { MetricWidget } from "./metric";
import { Correlations, DailySummary, HealthMonitor, HuellaRadarWidget, Insights, KpiStrip, PeriodCompare, RecoveryCalendar, SleepStages, StrainRecovery, WeekdayPattern, Workouts } from "./analytics";
import { Goals, HuellaTimeline, JournalQuick, LifestyleFactors, TripsImpact } from "./lifestyle";
import type { WidgetProps } from "./shell";

const metric = (m: MetricKey): ComponentType<WidgetProps> => {
  const C = (p: WidgetProps) => <MetricWidget metric={m} p={p} />;
  C.displayName = `Metric(${m})`;
  return C;
};
const wrap = (C: ComponentType<{ p: WidgetProps }>): ComponentType<WidgetProps> => {
  const W = (p: WidgetProps) => <C p={p} />;
  W.displayName = C.displayName ?? C.name;
  return W;
};

/** Registro central: id de widget → componente. Debe haber exactamente uno por entrada del catálogo (lo comprueba un test). */
export const COMPONENTS: Record<string, ComponentType<WidgetProps>> = {
  recovery: metric("recovery"),
  hrv: metric("hrv"),
  rhr: metric("rhr"),
  "recovery-calendar": wrap(RecoveryCalendar),
  "sleep-duration": metric("sleepHours"),
  "sleep-stages": wrap(SleepStages),
  "sleep-quality": metric("sleepPerf"),
  strain: metric("strain"),
  workouts: wrap(Workouts),
  "strain-recovery": wrap(StrainRecovery),
  spo2: metric("spo2"),
  "skin-temp": metric("skinTemp"),
  resp: metric("resp"),
  "health-monitor": wrap(HealthMonitor),
  "daily-summary": wrap(DailySummary),
  "kpi-strip": wrap(KpiStrip),
  "huella-radar": wrap(HuellaRadarWidget),
  "weekday-pattern": wrap(WeekdayPattern),
  correlations: wrap(Correlations),
  "period-compare": wrap(PeriodCompare),
  "huella-timeline": wrap(HuellaTimeline),
  "trips-impact": wrap(TripsImpact),
  "lifestyle-factors": wrap(LifestyleFactors),
  "journal-quick": wrap(JournalQuick),
  goals: wrap(Goals),
  insights: wrap(Insights),
};

export const REGISTERED_IDS = CATALOG.map((m) => m.id);
