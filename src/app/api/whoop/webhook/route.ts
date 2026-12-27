import { after } from "next/server";
import { whoopCreds } from "@/lib/server/env";
import { fail, json } from "@/lib/server/api";
import { getStorage, K } from "@/lib/server/storage";
import { rateLimit } from "@/lib/server/ratelimit";
import { parseEvent, verifyWhoopSignature } from "@/lib/server/whoop/webhook";
import { syncUser } from "@/lib/server/whoop/sync";
import type { Prefs } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Webhook de WHOOP. Público por naturaleza, así que: firma HMAC obligatoria (falla cerrado), tolerancia de
 * tiempo anti-replay, tope de tamaño y límite por usuario. Los eventos solo traen IDs: se resincroniza.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 10_000) return fail(413, "Demasiado grande");
  const ok = verifyWhoopSignature(raw, req.headers.get("x-whoop-signature"), req.headers.get("x-whoop-signature-timestamp"), whoopCreds()?.secret);
  if (!ok) return fail(401, "Firma no válida");
  const ev = parseEvent(raw);
  if (!ev) return fail(400, "Evento no válido");

  const s = getStorage();
  const uid = await s.get<string>(K.idxWhoop(ev.user_id));
  if (!uid) return json({ ok: true }); // usuario desconocido o desconectado: se ignora en silencio
  if (!(await rateLimit("webhook", uid, 6, 60)).ok) return json({ ok: true, coalesced: true });

  after(async () => {
    try {
      const prefs = await s.get<Prefs>(K.state(uid, "prefs"));
      await syncUser(uid, { mode: "incremental", tz: prefs?.tz ?? "Europe/Madrid", budgetMs: 30_000 });
    } catch (e) {
      console.error("[webhook] sync error", e instanceof Error ? e.message : "error");
    }
  });
  return json({ ok: true });
}
