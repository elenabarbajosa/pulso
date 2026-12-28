import "server-only";

const preview = (s: string) => `${s.length}b:${s.slice(0, 8).replace(/\s/g, "_")}${s.length > 8 ? "…" : ""}`;

/** Cadenas que deben pasar por JSON.parse (no escalares legados almacenados sin comillas). */
function looksLikeJsonDocument(s: string): boolean {
  if (s.startsWith("{") || s.startsWith("[") || s.startsWith('"')) return true;
  if (s === "true" || s === "false" || s === "null") return true;
  return /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s);
}

/**
 * Decodifica valores guardados con JSON.stringify en Redis.
 * - Acepta objetos ya deserializados (p. ej. clientes con auto-deserialización).
 * - Desenvuelve cadenas JSON doblemente codificadas (parse repetido acotado).
 * - Escalares sin comillas (UUID, fechas ISO mal escritas, etc.): devuelve la cadena tal cual en el primer nivel.
 */
export function decodeStored<T>(raw: unknown, hint?: string, opts?: { strict?: boolean }): T | null {
  if (raw == null) return null;
  if (typeof raw === "object") return raw as T;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let current: unknown = trimmed;
  for (let depth = 0; depth < 4; depth++) {
    if (typeof current !== "string") break;
    const s = current.trim();
    if (!looksLikeJsonDocument(s)) {
      if (depth === 0) return s as T;
      break;
    }
    try {
      current = JSON.parse(s);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "parse";
      const ctx = hint ? ` ${hint}` : "";
      if (opts?.strict) throw new Error(`[storage]${ctx} ${msg} (${preview(trimmed)})`);
      console.warn(`[storage] decode skipped${ctx}: ${msg} (${preview(trimmed)})`);
      return null;
    }
  }
  return current as T;
}