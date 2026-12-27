import "server-only";
import { getStorage, K } from "./storage";

export interface LimitResult {
  ok: boolean;
  remaining: number;
  retryAfter: number;
}

/** Ventana fija. `scope` + `id` (p. ej. "sync", userId). Falla "abierto" solo si el almacenamiento no responde. */
export async function rateLimit(scope: string, id: string, max: number, windowSec: number): Promise<LimitResult> {
  const bucket = Math.floor(Date.now() / 1000 / windowSec);
  try {
    const n = await getStorage().incr(K.rl(scope, id, bucket), windowSec + 5);
    return { ok: n <= max, remaining: Math.max(0, max - n), retryAfter: windowSec - (Math.floor(Date.now() / 1000) % windowSec) };
  } catch (e) {
    console.error("[ratelimit] storage error", (e as Error).message);
    return { ok: true, remaining: max, retryAfter: 0 };
  }
}
