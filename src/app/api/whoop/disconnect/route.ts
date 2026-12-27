import { z } from "zod";
import { guard, json, readBody, safeError } from "@/lib/server/api";
import { revokeAndForget } from "@/lib/server/whoop/connection";
import { getSyncMeta, toPublicStatus } from "@/lib/server/users";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await guard(req, { scope: "disconnect", max: 5, windowSec: 300, mutating: true });
  if ("res" in g) return g.res;
  const body = await readBody(req, z.object({ purge: z.boolean() }), 200);
  if ("res" in body) return body.res;
  try {
    const { revoked } = await revokeAndForget(g.user.id, { purge: body.data.purge });
    return json({ revoked, connection: toPublicStatus(await getSyncMeta(g.user.id)) });
  } catch (e) {
    return safeError(e, "disconnect");
  }
}
