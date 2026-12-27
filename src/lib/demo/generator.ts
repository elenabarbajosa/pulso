// Datos FICTICIOS de demostración. Determinista (PRNG con semilla). No procede de ninguna persona real.
import type { DayRecord, JournalEntry, Workout } from "../types";
import { addDays, weekday } from "../time";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEMO_CITIES = ["Londres", "Nueva York", "Fráncfort", "Lisboa", "París", "Ciudad de México", "Milán", "Dubái"];
export const DEMO_HOME = "Madrid";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const r1 = (v: number) => Math.round(v * 10) / 10;

export interface DemoData {
  days: DayRecord[];
  journal: JournalEntry[];
}

export function generateDemo(endDate: string, nDays = 430, seed = 20260101): DemoData {
  const rnd = mulberry32(seed);
  const gauss = () => {
    let u = 0;
    let v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  const start = addDays(endDate, -(nDays - 1));
  const dates = Array.from({ length: nDays }, (_, i) => addDays(start, i));

  // Viajes: ~9 al año, 2-6 días, no en los últimos 2 días
  const tripCity = new Map<string, string>();
  let cursor = 12;
  let c = 0;
  while (cursor < nDays - 6) {
    const len = 2 + Math.floor(rnd() * 5);
    const city = DEMO_CITIES[c++ % DEMO_CITIES.length];
    for (let k = 0; k < len; k++) tripCity.set(dates[cursor + k], city);
    cursor += len + 25 + Math.floor(rnd() * 22);
  }

  const days: DayRecord[] = [];
  const journal: JournalEntry[] = [];
  let hrvDev = 0; // AR(1)
  let prevAlcohol = false;
  let prevStrain = 8;
  const alcoholLog: boolean[] = [];

  for (let i = 0; i < nDays; i++) {
    const date = dates[i];
    const wd = weekday(date);
    const city = tripCity.get(date) ?? null;
    const trip = city ? 1 : 0;
    const weekend = wd >= 5;
    const fitness = (i / nDays) * 5; // mejora gradual
    const season = Math.sin((i / 365) * 2 * Math.PI) * 1.5;

    // Hábitos del día (se registran en el diario; afectan a la noche → métricas del día siguiente)
    const alcohol = rnd() < (wd === 4 || wd === 5 ? 0.4 : 0.12) + trip * 0.25;
    const caffeine = clamp(Math.round(2.3 + gauss() * 1.1 + (wd < 4 ? 0.4 : 0)), 0, 7);
    const stress = clamp(Math.round(2.6 + (wd < 4 ? 0.7 : -0.5) + trip * 0.5 + gauss() * 0.9), 1, 5);

    const sleepHours = clamp(7.15 + (weekend ? 0.45 : 0) - 0.12 * (stress - 3) - 0.55 * trip - (prevAlcohol ? 0.25 : 0) + gauss() * 0.5, 4.6, 9.4);
    hrvDev = 0.62 * hrvDev + gauss() * 4.2;
    const hrv = clamp(63 + fitness + season + hrvDev - (prevAlcohol ? 11 : 0) - trip * 6 + (sleepHours - 7.2) * 3 - (stress - 3) * 1.4, 28, 118);
    const rhr = clamp(53.5 - fitness * 0.5 + (prevAlcohol ? 3.2 : 0) + trip * 1.8 + (stress - 3) * 0.5 + gauss() * 1.4, 42, 72);
    const recovery = clamp(72 + (hrv - 63) * 0.85 - (rhr - 53) * 1.3 + (sleepHours - 7.2) * 5.5 - (prevStrain - 9) * 0.9 + gauss() * 6, 4, 99);

    // Actividad
    const workouts: Workout[] = [];
    const plan: [string, number][] = [["run", 45], ["strength", 50], ["cycling", 70], ["padel", 80], ["golf", 200], ["walk", 40]];
    const pickBy: Record<number, number> = { 0: 0, 1: 1, 2: 0, 3: 1, 4: 5, 5: 3, 6: 2 };
    if (rnd() < (trip ? 0.45 : weekend ? 0.8 : 0.62) && recovery > 25) {
      const [sport, mins] = plan[rnd() < 0.8 ? pickBy[wd] : Math.floor(rnd() * plan.length)];
      const minutes = Math.round(mins * (0.8 + rnd() * 0.5));
      const intensity = sport === "walk" ? 0.35 : sport === "golf" ? 0.4 : 0.65 + rnd() * 0.25;
      const strainW = r1(clamp(intensity * (minutes / 60) * 11 + 2, 2, 19));
      workouts.push({
        id: `demo-${date}`,
        sport,
        minutes,
        strain: strainW,
        avgHr: Math.round(105 + intensity * 55),
        maxHr: Math.round(135 + intensity * 50),
        kcal: Math.round(minutes * (5 + intensity * 9)),
      });
    }
    const strain = clamp(5 + (workouts[0]?.strain ?? 0) * 0.62 + rnd() * 3 + (weekend ? 0.8 : 0), 2.5, 20.4);

    const deep = sleepHours * clamp(0.17 + gauss() * 0.02 - (prevAlcohol ? 0.03 : 0), 0.08, 0.25);
    const rem = sleepHours * clamp(0.22 + gauss() * 0.02 - (prevAlcohol ? 0.03 : 0), 0.1, 0.3);
    const awake = clamp(0.5 + gauss() * 0.15, 0.15, 1.2);
    const light = Math.max(0.5, sleepHours - deep - rem);

    // Ausencias realistas: la pulsera no se llevó (≈3 % de los días)
    const missingAll = rnd() < 0.03 && i < nDays - 2;
    const missingSkin = rnd() < 0.04;

    days.push({
      date,
      recovery: missingAll ? null : Math.round(recovery),
      hrv: missingAll ? null : Math.round(hrv),
      rhr: missingAll ? null : Math.round(rhr),
      spo2: missingAll || missingSkin ? null : r1(clamp(96.3 + gauss() * 0.7, 93, 99)),
      skinTemp: missingAll || missingSkin ? null : r1(clamp(33.9 + gauss() * 0.35 + trip * 0.15, 32.5, 35.5)),
      resp: missingAll ? null : r1(clamp(14.4 + gauss() * 0.4 + (prevAlcohol ? 0.4 : 0), 12.5, 17)),
      sleepHours: missingAll ? null : r1(sleepHours),
      sleepPerf: missingAll ? null : Math.round(clamp((sleepHours / 8) * 92 + gauss() * 4, 35, 100)),
      sleepEff: missingAll ? null : Math.round(clamp(91 + gauss() * 3 - (prevAlcohol ? 2 : 0), 70, 99)),
      sleepCons: missingAll ? null : Math.round(clamp(78 + gauss() * 8 - trip * 8, 40, 98)),
      deepH: missingAll ? null : r1(deep),
      remH: missingAll ? null : r1(rem),
      lightH: missingAll ? null : r1(light),
      awakeH: missingAll ? null : r1(awake),
      strain: missingAll && rnd() < 0.5 ? null : r1(strain),
      kcal: missingAll ? null : Math.round(2250 + strain * 62 + gauss() * 90),
      workouts,
    });

    // Diario (no todos los días: ~88 % registrado)
    if (rnd() < 0.88 || city) {
      const notes = city ? [`Viaje de trabajo (${city})`, "Reuniones todo el día", "Vuelo temprano"] : stress >= 4 ? ["Día intenso de reuniones", "Cierre trimestral"] : [];
      journal.push({
        date,
        alcohol,
        caffeine,
        stress,
        city,
        note: notes.length && rnd() < 0.5 ? notes[Math.floor(rnd() * notes.length)] : "",
        tags: city ? ["viaje"] : stress >= 4 ? ["estrés"] : [],
      });
    }

    alcoholLog.push(alcohol);
    prevAlcohol = alcohol;
    prevStrain = strain;
  }

  // La pulsera no registró "hoy" aún por completo: se deja tal cual (ya hay valores de recovery y sueño).
  return { days, journal };
}
