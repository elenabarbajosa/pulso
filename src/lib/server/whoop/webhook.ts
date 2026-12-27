import "server-only";
import { hmacBase64, safeEqual } from "../crypto";

/**
 * Verificación de la firma de webhooks de WHOOP.
 * Esquema documentado por guías de terceros (Hookdeck) sobre la documentación de WHOOP:
 *   firma = Base64( HMAC-SHA256( clientSecret, timestamp + cuerpoCrudo ) )
 *   cabeceras: X-WHOOP-Signature y X-WHOOP-Signature-Timestamp.
 * ⚠ Debe validarse con un evento real antes de confiar en ello en producción (ver docs/WHOOP.md).
 */
export function verifyWhoopSignature(rawBody: string, signature: string | null, timestamp: string | null, secret: string | undefined, nowMs = Date.now(), toleranceMs = 5 * 60_000): boolean {
  if (!secret || !signature || !timestamp) return false; // falla cerrado
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const tsMs = ts < 1e12 ? ts * 1000 : ts; // acepta segundos o milisegundos
  if (Math.abs(nowMs - tsMs) > toleranceMs) return false; // anti-replay
  return safeEqual(hmacBase64(secret, timestamp + rawBody), signature);
}

export interface WebhookEvent {
  user_id: number | string;
  id: number | string;
  type: string;
  trace_id?: string;
}

export function parseEvent(raw: string): WebhookEvent | null {
  try {
    const e = JSON.parse(raw) as WebhookEvent;
    return e && e.user_id != null && typeof e.type === "string" ? e : null;
  } catch {
    return null;
  }
}
