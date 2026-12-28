import { addDays, todayIn } from "@/lib/time";
import { guard, json, safeError } from "@/lib/server/api";
import { getStorage, K } from "@/lib/server/storage";
import { getSyncMeta, toPublicStatus } from "@/lib/server/users";
import { readDays, BACKFILL_DAYS } from "@/lib/server/whoop/sync";
import { hasWhoop } from "@/lib/server/env";
import type { JournalEntry, Prefs } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Una sola petición con todo el estado del usuario autenticado. */
export async function GET(req: Request) {
  const g = await guard(req, { scope: "bootstrap", max: 60, windowSec: 60 });
  if ("res" in g) return g.res;
  const uid = g.user.id;
  try {
    const s = getStorage();
    const [prefs, views, goals, journal, sync] = await Promise.all([
      s.getDoc<Prefs>(K.state(uid, "prefs")),
      s.getDoc<unknown>(K.state(uid, "views")),
      s.getDoc<unknown>(K.state(uid, "goals")),
      s.hgetall<JournalEntry>(K.journal(uid)),
      getSyncMeta(uid),
    ]);
    const tz = prefs?.data.tz ?? "Europe/Madrid";
    const today = todayIn(tz);
    let days: Awaited<ReturnType<typeof readDays>> = [];
    try {
      days = await readDays(uid, addDays(today, -(BACKFILL_DAYS + 30)), today);
    } catch (e) {
      console.error("[api:bootstrap] days load failed", e instanceof Error ? e.message : "error", { uid: uid.slice(0, 8) });
    }
    return json({
      user: g.user,
      prefs,
      views,
      goals,
      journal: Object.values(journal).filter((e): e is JournalEntry => e != null && typeof e === "object" && "date" in e),
      days,
      connection: toPublicStatus(sync),
      whoopAvailable: hasWhoop(),
    });
  } catch (e) {
    return safeError(e, "bootstrap");
  }
}
