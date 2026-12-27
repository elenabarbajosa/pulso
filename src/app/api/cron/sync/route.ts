import { cronSecret } from "@/lib/server/env";
import { safeEqual } from "@/lib/server/crypto";
import { fail, json, safeError } from "@/lib/server/api";
import { getStorage, K } from "@/lib/server/storage";
import { getSyncMeta } from "@/lib/server/users";
import { syncUser } from "@/lib/server/whoop/sync";
import type { Prefs } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_USERS_PER_RUN = 40;

/** Sincronización periódica (Vercel Cron). Protegida por CRON_SECRET (cabecera Authorization: Bearer). */
export async function GET(req: Request) {
  const secret = cronSecret();
  const h = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(h, `Bearer ${secret}`)) return fail(401, "No autorizado");
  try {
    const s = getStorage();
    const ids = (await s.smembers(K.users)).slice(0, MAX_USERS_PER_RUN);
    let ok = 0;
    let failed = 0;
    const deadline = Date.now() + 240_000;
    for (const uid of ids) {
      if (Date.now() > deadline) break;
      const meta = await getSyncMeta(uid);
      if (meta.state !== "connected") continue;
      const prefs = await s.get<Prefs>(K.state(uid, "prefs"));
      const r = await syncUser(uid, { mode: meta.backfillDone ? "incremental" : "backfill", tz: prefs?.tz ?? "Europe/Madrid", budgetMs: 20_000 });
      r.ok ? ok++ : failed++;
    }
    return json({ ok, failed });
  } catch (e) {
    return safeError(e, "cron");
  }
}
