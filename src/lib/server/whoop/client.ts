import "server-only";
import { WHOOP_API } from "./oauth";

export class WhoopApiError extends Error {
  constructor(public status: number, public path: string) {
    super(`WHOOP API ${status} en ${path}`);
  }
}

export interface ClientOpts {
  getToken: (forceRefresh?: boolean) => Promise<string>;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
  /** Tope de páginas por colección (protección frente a bucles) */
  maxPages?: number;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Cliente mínimo de la API v2: paginación por `next_token`, reintento en 429 y un reintento con token nuevo en 401. */
export class WhoopClient {
  private f: typeof fetch;
  private sleep: (ms: number) => Promise<void>;
  private maxRetries: number;
  private maxPages: number;
  requests = 0;

  constructor(private o: ClientOpts) {
    this.f = o.fetchImpl ?? fetch;
    this.sleep = o.sleep ?? wait;
    this.maxRetries = o.maxRetries ?? 3;
    this.maxPages = o.maxPages ?? 60;
  }

  async get<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(WHOOP_API + path);
    for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
      const token = await this.o.getToken(refreshed);
      this.requests++;
      const res = await this.f(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store" });
      if (res.ok) {
        const ct = res.headers.get("content-type") ?? "";
        const text = await res.text();
        if (!text) return {} as T;
        if (!/json/i.test(ct) && !/^[\[{]/.test(text.trim())) {
          console.warn(`[whoop] non-JSON ${res.status} ${path} ct=${ct || "-"} len=${text.length}`);
          throw new WhoopApiError(res.status, path);
        }
        try {
          return JSON.parse(text) as T;
        } catch (e) {
          console.warn(`[whoop] JSON parse ${path}: ${e instanceof Error ? e.message : "error"} len=${text.length}`);
          throw new WhoopApiError(res.status, path);
        }
      }
      if (res.status === 401 && !refreshed) {
        refreshed = true;
        continue;
      }
      if (res.status === 429 && attempt < this.maxRetries) {
        const ra = Number(res.headers.get("retry-after"));
        const delay = Number.isFinite(ra) && ra > 0 ? ra * 1000 : Math.min(30_000, 2000 * 2 ** attempt);
        await this.sleep(delay);
        continue;
      }
      if (res.status >= 500 && attempt < this.maxRetries) {
        await this.sleep(1000 * 2 ** attempt);
        continue;
      }
      throw new WhoopApiError(res.status, path);
    }
  }

  /** Recorre una colección paginada (limit máx. 25; start inclusivo, end exclusivo). */
  async collect<T>(path: string, start: string, end: string): Promise<T[]> {
    const out: T[] = [];
    let next: string | undefined;
    for (let page = 0; page < this.maxPages; page++) {
      const r: { records?: T[]; next_token?: string | null } = await this.get(path, { limit: 25, start, end, nextToken: next });
      out.push(...(r.records ?? []));
      if (!r.next_token) return out;
      next = r.next_token;
    }
    throw new Error(`Paginación excedió ${this.maxPages} páginas en ${path}`);
  }
}
