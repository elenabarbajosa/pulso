import { z } from "zod";
import { fail, guard, json, readBody, safeError } from "@/lib/server/api";
import { deleteUserData, exportUser } from "@/lib/server/users";
import { revokeAndForget } from "@/lib/server/whoop/connection";

export const dynamic = "force-dynamic";

/** GET → exportación JSON completa (sin tokens) */
export async function GET(req: Request) {
  const g = await guard(req, { scope: "export", max: 5, windowSec: 300 });
  if ("res" in g) return g.res;
  try {
    const data = await exportUser(g.user.id);
    return new Response(JSON.stringify(data, null, 2), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="pulso-export.json"', "Cache-Control": "no-store" },
    });
  } catch (e) {
    return safeError(e, "export");
  }
}

/** DELETE → revoca WHOOP (si procede) y borra TODOS los datos. Exige confirmación explícita. */
export async function DELETE(req: Request) {
  const g = await guard(req, { scope: "delete", max: 3, windowSec: 300, mutating: true });
  if ("res" in g) return g.res;
  const body = await readBody(req, z.object({ confirm: z.literal("ELIMINAR") }), 1000);
  if ("res" in body) return fail(400, "Confirmación requerida");
  try {
    await revokeAndForget(g.user.id, { purge: true });
    await deleteUserData(g.user.id);
    return json({ ok: true });
  } catch (e) {
    return safeError(e, "delete-account");
  }
}
