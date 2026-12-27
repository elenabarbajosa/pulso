// Tipos de dominio compartidos entre cliente y servidor.

export type Locale = "es" | "en";
export type TemplateId = "visual" | "executive" | "huella";
export type ThemeMode = "light" | "dark" | "system";
export type Density = "comfortable" | "compact";

export interface Workout {
  id: string;
  sport: string;
  minutes: number;
  strain: number | null;
  avgHr: number | null;
  maxHr: number | null;
  kcal: number | null;
}

/** Un día fisiológico normalizado. `null` = dato ausente (NUNCA se interpreta como 0). */
export interface DayRecord {
  date: string; // YYYY-MM-DD en la zona horaria del usuario
  recovery: number | null; // 0-100 (puntuación derivada por WHOOP)
  hrv: number | null; // ms RMSSD
  rhr: number | null; // lpm
  spo2: number | null; // %
  skinTemp: number | null; // °C
  resp: number | null; // rpm
  sleepHours: number | null;
  sleepPerf: number | null; // %
  sleepEff: number | null; // %
  sleepCons: number | null; // %
  deepH: number | null;
  remH: number | null;
  lightH: number | null;
  awakeH: number | null;
  strain: number | null; // 0-21
  kcal: number | null;
  workouts: Workout[];
}

export interface JournalEntry {
  date: string;
  alcohol: boolean;
  caffeine: number | null; // tazas
  stress: number | null; // 1-5
  city: string | null; // ciudad si el día se pasó fuera de casa
  note: string;
  tags: string[];
}

export type EnrichedDay = DayRecord & { journal: JournalEntry | null };

export type MetricKey =
  | "recovery"
  | "hrv"
  | "rhr"
  | "spo2"
  | "skinTemp"
  | "resp"
  | "sleepHours"
  | "sleepPerf"
  | "sleepEff"
  | "sleepCons"
  | "deepH"
  | "remH"
  | "strain"
  | "kcal";

export interface Range {
  from: string;
  to: string;
}

export type PeriodPreset = "7d" | "30d" | "90d" | "365d" | "mtd" | "ytd" | "custom";

export interface PeriodSpec {
  preset: PeriodPreset;
  from?: string;
  to?: string;
}

export type SizeId = "S" | "M" | "L" | "W" | "XL";

export interface WidgetItem {
  id: string; // id de instancia
  widget: string; // id del registro
  size: SizeId;
  viz?: string;
  period?: PeriodPreset | null; // null = hereda de la vista
  settings?: Record<string, string | number | boolean>;
  hidden?: boolean;
}

export interface ViewDef {
  id: string;
  name: string; // nombre visible (para vistas por defecto se usa nameKey si existe)
  nameKey?: string;
  builtin: boolean;
  touched: boolean; // true si el usuario la modificó (no se regenera al cambiar de plantilla)
  period: PeriodPreset;
  custom?: { from: string; to: string };
  desktop: WidgetItem[];
  mobile: WidgetItem[] | null;
}

export interface Prefs {
  locale: Locale;
  tz: string;
  theme: ThemeMode;
  template: TemplateId;
  density: Density;
  defaultViewId: string;
  mobileMode: "auto" | "custom";
  onboarded: boolean;
  homeCity: string;
  metrics: MetricKey[];
  displayName: string;
}

export interface Goals {
  sleepHours: number;
  weeklyWorkouts: number;
  recoveryTarget: number;
}

export interface ConnectionStatus {
  provider: "whoop";
  state: "disconnected" | "connected" | "needs_reconnect";
  lastSyncAt: string | null;
  lastSyncOk: boolean | null;
  lastError: string | null;
  backfillOldest: string | null;
  backfillDone: boolean;
  scopes: string[];
}

export interface PublicUser {
  id: string;
  name: string;
  email: string | null;
}
