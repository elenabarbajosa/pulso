// Estadística determinista. Sin IA, sin dependencias.
// Convención: `null`/`undefined` = dato ausente y se EXCLUYE (nunca cuenta como 0).

export type Maybe = number | null | undefined;

export const valid = (xs: Maybe[]): number[] =>
  xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));

export function mean(xs: Maybe[]): number | null {
  const v = valid(xs);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Desviación típica muestral (n-1). */
export function sd(xs: Maybe[]): number | null {
  const v = valid(xs);
  if (v.length < 2) return null;
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
}

export function quantile(xs: Maybe[], q: number): number | null {
  const v = valid(xs).sort((a, b) => a - b);
  if (!v.length) return null;
  const pos = (v.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}

export const median = (xs: Maybe[]) => quantile(xs, 0.5);
export const min = (xs: Maybe[]) => (valid(xs).length ? Math.min(...valid(xs)) : null);
export const max = (xs: Maybe[]) => (valid(xs).length ? Math.max(...valid(xs)) : null);

/** Media móvil que exige al menos `minShare` de datos válidos en la ventana. */
export function rolling(xs: Maybe[], window: number, minShare = 0.6): (number | null)[] {
  return xs.map((_, i) => {
    const slice = xs.slice(Math.max(0, i - window + 1), i + 1);
    const v = valid(slice);
    return v.length >= Math.ceil(window * minShare) ? v.reduce((a, b) => a + b, 0) / v.length : null;
  });
}

// ───────── distribución t de Student (para p-valores) ─────────

function lgamma(x: number): number {
  const c = [
    76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2,
    -0.5395239384953e-5,
  ];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const ci of c) ser += ci / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function incBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** p-valor bilateral de un estadístico t con `df` grados de libertad. */
export function tTwoSidedP(t: number, df: number): number {
  if (!Number.isFinite(t) || df <= 0) return 1;
  return incBeta(df / 2, 0.5, df / (df + t * t));
}

// ───────── correlación, tendencia, comparación ─────────

export interface Corr {
  r: number;
  n: number;
  p: number;
}

/** Pearson con emparejamiento por pares completos. Devuelve null si n < 8 o varianza nula. */
export function pearson(xs: Maybe[], ys: Maybe[], minN = 8): Corr | null {
  const px: number[] = [];
  const py: number[] = [];
  for (let i = 0; i < Math.min(xs.length, ys.length); i++) {
    const a = xs[i];
    const b = ys[i];
    if (typeof a === "number" && typeof b === "number" && Number.isFinite(a) && Number.isFinite(b)) {
      px.push(a);
      py.push(b);
    }
  }
  const n = px.length;
  if (n < minN) return null;
  const mx = px.reduce((a, b) => a + b, 0) / n;
  const my = py.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (px[i] - mx) ** 2;
    syy += (py[i] - my) ** 2;
    sxy += (px[i] - mx) * (py[i] - my);
  }
  if (sxx === 0 || syy === 0) return null;
  const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
  const t = (r * Math.sqrt(n - 2)) / Math.sqrt(Math.max(1e-12, 1 - r * r));
  return { r, n, p: tTwoSidedP(t, n - 2) };
}

export interface Trend {
  slope: number; // unidades por día
  r2: number;
  p: number;
  n: number;
}

/** Regresión lineal sobre el índice de día (los huecos se conservan como posiciones). */
export function linearTrend(ys: Maybe[], minN = 10): Trend | null {
  const xs = ys.map((_, i) => i);
  const c = pearson(xs, ys, minN);
  if (!c) return null;
  const pts = ys.map((y, i) => [i, y] as const).filter(([, y]) => typeof y === "number") as [number, number][];
  const mx = pts.reduce((a, [x]) => a + x, 0) / pts.length;
  const my = pts.reduce((a, [, y]) => a + y, 0) / pts.length;
  const sxx = pts.reduce((a, [x]) => a + (x - mx) ** 2, 0);
  const sxy = pts.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0);
  return { slope: sxy / sxx, r2: c.r * c.r, p: c.p, n: c.n };
}

export interface Welch {
  diff: number; // mean(a) - mean(b)
  meanA: number;
  meanB: number;
  nA: number;
  nB: number;
  p: number;
}

/** Prueba t de Welch entre dos grupos. null si algún grupo tiene < minN datos. */
export function welch(a: Maybe[], b: Maybe[], minN = 5): Welch | null {
  const va = valid(a);
  const vb = valid(b);
  if (va.length < minN || vb.length < minN) return null;
  const ma = mean(va)!;
  const mb = mean(vb)!;
  const sa = sd(va)!;
  const sb = sd(vb)!;
  const se2 = sa ** 2 / va.length + sb ** 2 / vb.length;
  if (se2 === 0) return null;
  const t = (ma - mb) / Math.sqrt(se2);
  const df = se2 ** 2 / ((sa ** 2 / va.length) ** 2 / (va.length - 1) + (sb ** 2 / vb.length) ** 2 / (vb.length - 1));
  return { diff: ma - mb, meanA: ma, meanB: mb, nA: va.length, nB: vb.length, p: tTwoSidedP(t, df) };
}

export interface Baseline {
  mean: number;
  sd: number;
  n: number;
  lo: number;
  hi: number;
}

/** Línea base personal = media ± 1 DT de la ventana (excluye `exclude` si se indica). Exige n ≥ minN. */
export function baselineOf(values: Maybe[], minN = 10): Baseline | null {
  const v = valid(values);
  if (v.length < minN) return null;
  const m = mean(v)!;
  const s = sd(v) ?? 0;
  return { mean: m, sd: s, n: v.length, lo: m - s, hi: m + s };
}

export type RangeStatus = "within" | "watch" | "outside";

/** z respecto a la línea base personal. NO es un umbral médico. */
export function zScore(value: number, b: Baseline): number | null {
  return b.sd > 0 ? (value - b.mean) / b.sd : null;
}

export function statusFromZ(z: number | null): RangeStatus | null {
  if (z == null) return null;
  const a = Math.abs(z);
  return a <= 1 ? "within" : a <= 2 ? "watch" : "outside";
}

export interface Delta {
  cur: number | null;
  prev: number | null;
  diff: number | null;
  pct: number | null;
}

export function delta(cur: Maybe, prev: Maybe): Delta {
  const c = typeof cur === "number" ? cur : null;
  const p = typeof prev === "number" ? prev : null;
  return {
    cur: c,
    prev: p,
    diff: c != null && p != null ? c - p : null,
    pct: c != null && p != null && p !== 0 ? ((c - p) / Math.abs(p)) * 100 : null,
  };
}

/** Media por día de la semana (lunes = 0). Devuelve null en los días con < minN datos. */
export function weekdayMeans(dates: string[], values: Maybe[], weekdayOf: (d: string) => number, minN = 3) {
  const buckets: number[][] = Array.from({ length: 7 }, () => []);
  dates.forEach((d, i) => {
    const v = values[i];
    if (typeof v === "number" && Number.isFinite(v)) buckets[weekdayOf(d)].push(v);
  });
  return buckets.map((b) => ({ mean: b.length >= minN ? mean(b) : null, n: b.length }));
}

export function coverage(values: Maybe[]): number {
  return values.length ? valid(values).length / values.length : 0;
}
