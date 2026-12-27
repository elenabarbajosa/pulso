import { z } from "zod";
import { STATE_KEYS, type StateKey } from "@/lib/schemas";
import { fail, guard, json, readBody, safeError } from "@/lib/server/api";
import { getStorage, K } from "@/lib/server/storage";

export const dynamic = "force-dynamic";

const isKey = (k: string): k is StateKey => Object.prototype.hasOwnProperty.call(STATE_KEYS, k);

/** PUT /api/state/{prefs|views|goals}  body: { rev, data }. Control de versión para multidispositivo. */
export async function PUT(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  if (!isKey(key)) return fail(404, "No encontrado");
  const g = await guard(req, { scope: "state", max: 120, windowSec: 60, mutating: true });
  if ("res" in g) return g.res;
  const body = await readBody(req, z.object({ rev: z.number().int().min(0), data: z.unknown() }));
  if ("res" in body) return body.res;
  const parsed = STATE_KEYS[key].safeParse(body.data.data);
  if (!parsed.success) return fail(400, "Datos no válidos");
  try {
    const r = await getStorage().casDoc(K.state(g.user.id, key), body.data.rev, parsed.data);
    if (!r.ok) {
      const cur = await getStorage().getDoc(K.state(g.user.id, key));
      return json({ error: "Conflicto de versión", current: cur }, 409);
    }
    return json({ rev: r.rev });
  } catch (e) {
    return safeError(e, "state");
  }
}
