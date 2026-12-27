import { journalEntry } from "@/lib/schemas";
import { fail, guard, json, readBody, safeError } from "@/lib/server/api";
import { getStorage, K } from "@/lib/server/storage";

export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  const g = await guard(req, { scope: "journal", max: 120, windowSec: 60, mutating: true });
  if ("res" in g) return g.res;
  const body = await readBody(req, journalEntry, 5_000);
  if ("res" in body) return body.res;
  try {
    await getStorage().hset(K.journal(g.user.id), body.data.date, body.data);
    return json({ ok: true });
  } catch (e) {
    return safeError(e, "journal");
  }
}

export async function DELETE(req: Request) {
  const g = await guard(req, { scope: "journal", max: 120, windowSec: 60, mutating: true });
  if ("res" in g) return g.res;
  const date = new URL(req.url).searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(400, "Fecha no válida");
  try {
    await getStorage().hdel(K.journal(g.user.id), date);
    return json({ ok: true });
  } catch (e) {
    return safeError(e, "journal");
  }
}
