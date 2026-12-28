import "server-only";
import { open, seal, type Sealed } from "../crypto";
import { decodeStored } from "../storage/codec";
import { getStorage, K } from "../storage";
import { refreshTokens, WhoopAuthError, type TokenResponse } from "./oauth";
import { getSyncMeta } from "../users";

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // ms epoch
  scope: string;
}

export async function saveTokens(uid: string, t: StoredTokens) {
  await getStorage().set(K.whoopTokens(uid), seal(JSON.stringify(t), `whoop:${uid}`));
}

export async function loadTokens(uid: string): Promise<StoredTokens | null> {
  const s = await getStorage().get<Sealed>(K.whoopTokens(uid));
  if (!s) return null;
  const plain = open(s, `whoop:${uid}`);
  const parsed = decodeStored<StoredTokens>(plain, `tokens uid=${uid.slice(0, 8)}…`, { strict: false });
  if (!parsed || typeof parsed.accessToken !== "string") return null;
  return parsed;
}

export const fromResponse = (r: TokenResponse, prevRefresh?: string): StoredTokens => ({
  accessToken: r.access_token,
  refreshToken: r.refresh_token ?? prevRefresh ?? "",
  expiresAt: Date.now() + r.expires_in * 1000,
  scope: r.scope ?? "",
});

export class NeedsReconnect extends Error {
  constructor() {
    super("La conexión con WHOOP caducó o fue revocada");
  }
}

const SKEW_MS = 90_000;

/**
 * Devuelve un access token válido. Si hay que refrescar, lo hace bajo un bloqueo distribuido por usuario
 * para que dos peticiones simultáneas no gasten el mismo refresh token (WHOOP lo rota en cada uso).
 */
export async function getAccessToken(uid: string, opts: { force?: boolean; fetchImpl?: typeof fetch } = {}): Promise<string> {
  const s = getStorage();
  let tokens = await loadTokens(uid);
  if (!tokens) throw new NeedsReconnect();
  if (!opts.force && tokens.expiresAt - SKEW_MS > Date.now()) return tokens.accessToken;

  const lockKey = K.lock(`whoop-refresh:${uid}`);
  const got = await s.setNX(lockKey, "1", 30);
  if (!got) {
    // Otro proceso está refrescando: esperamos a que publique el par nuevo
    const before = tokens.expiresAt;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const t = await loadTokens(uid);
      if (t && t.expiresAt !== before && t.expiresAt - SKEW_MS > Date.now()) return t.accessToken;
    }
    throw new Error("Tiempo de espera agotado esperando al refresco de token");
  }
  try {
    // Re-lectura tras adquirir el bloqueo: quizá ya lo refrescó otro
    tokens = (await loadTokens(uid)) ?? tokens;
    if (!opts.force && tokens.expiresAt - SKEW_MS > Date.now()) return tokens.accessToken;
    try {
      const fresh = fromResponse(await refreshTokens(tokens.refreshToken, opts.fetchImpl), tokens.refreshToken);
      await saveTokens(uid, fresh); // guardar INMEDIATAMENTE el nuevo par
      return fresh.accessToken;
    } catch (e) {
      if (e instanceof WhoopAuthError && (e.status === 400 || e.status === 401)) {
        const meta = await getSyncMeta(uid);
        await s.set(K.sync(uid), { ...meta, state: "needs_reconnect", lastSyncOk: false, lastError: "Reconexión necesaria" });
        throw new NeedsReconnect();
      }
      throw e;
    }
  } finally {
    await s.del(lockKey);
  }
}
