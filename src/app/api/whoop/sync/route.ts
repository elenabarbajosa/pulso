import { z } from "zod";
import { guard, json, readBody, safeError } from "@/lib/server/api";
import { getStorage, K } from "@/lib/server/storage";
import { syncUser } from "@/lib/server/whoop/sync";
import { getSyncMeta, toPublicStatus } from "@/lib/server/users";
import type { Prefs } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Sincronización manual. Para el histórico, el cliente repite la llamada con mode=backfill hasta backfillDone. */
export async function POST(req: Request) {
  const g = await guard(req, { scope: "sync", max: 20, windowSec: 60, mutating: true });
  if ("res" in g) return g.res;
  const body = await readBody(req, z.object({ mode: z.enum(["incremental", "backfill"]) }), 200);
  if ("res" in body) return body.res;
  try {
    const prefs = await getStorage().get<Prefs>(K.state(g.user.id, "prefs"));
    const r = await syncUser(g.user.id, { mode: body.data.mode, tz: prefs?.tz ?? "Europe/Madrid", budgetMs: 40_000 });
    return json({ result: r, connection: toPublicStatus(await getSyncMeta(g.user.id)) }, r.ok ? 200 : 502);
  } catch (e) {
    return safeError(e, "sync");
  }
}
