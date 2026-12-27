import "server-only";
import { getStorage, K } from "../storage";
import { emptySync, getSyncMeta } from "../users";
import { getAccessToken, loadTokens } from "./tokens";
import { WHOOP_API } from "./oauth";

/**
 * Desconecta WHOOP: revoca el acceso en WHOOP (DELETE /v2/user/access, mejor esfuerzo), borra tokens cifrados
 * y el índice de webhooks. Con `purge` también borra los datos de salud sincronizados.
 */
export async function revokeAndForget(uid: string, o: { purge: boolean }) {
  const s = getStorage();
  const meta = await getSyncMeta(uid);
  let revoked = false;
  try {
    if (await loadTokens(uid)) {
      const token = await getAccessToken(uid);
      const res = await fetch(`${WHOOP_API}/v2/user/access`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      revoked = res.status === 204 || res.ok;
    }
  } catch {
    /* si falla la revocación remota, igualmente se olvidan los tokens localmente */
  }
  const keys = [K.whoopTokens(uid), K.cache(uid, "profile"), K.cache(uid, "body")];
  if (meta.whoopUserId) keys.push(K.idxWhoop(meta.whoopUserId));
  if (o.purge) keys.push(K.days(uid));
  await s.del(...keys);
  await s.set(K.sync(uid), o.purge ? emptySync() : { ...emptySync(), backfillOldest: meta.backfillOldest, backfillDone: meta.backfillDone });
  return { revoked };
}
