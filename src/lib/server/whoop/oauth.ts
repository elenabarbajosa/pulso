import "server-only";
import { whoopCreds, whoopRedirectUri } from "../env";

// URLs y ámbitos verificados en developer.whoop.com (OAuth 2.0 + API v2).
export const WHOOP_AUTH_URL = "https://api.prod.whoop.com/oauth/oauth2/auth";
export const WHOOP_TOKEN_URL = "https://api.prod.whoop.com/oauth/oauth2/token";
export const WHOOP_API = "https://api.prod.whoop.com/developer";

export const WHOOP_SCOPES = ["offline", "read:recovery", "read:cycles", "read:sleep", "read:workout", "read:profile", "read:body_measurement"] as const;

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
  token_type?: string;
}

export function buildAuthUrl(state: string): string {
  const c = whoopCreds();
  if (!c) throw new Error("WHOOP no configurado");
  const u = new URL(WHOOP_AUTH_URL);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", c.id);
  u.searchParams.set("redirect_uri", whoopRedirectUri());
  u.searchParams.set("scope", WHOOP_SCOPES.join(" "));
  u.searchParams.set("state", state);
  return u.toString();
}

export class WhoopAuthError extends Error {
  constructor(public status: number, public code: string, msg: string) {
    super(msg);
  }
}

async function tokenRequest(body: Record<string, string>, f: typeof fetch): Promise<TokenResponse> {
  const c = whoopCreds();
  if (!c) throw new Error("WHOOP no configurado");
  const res = await f(WHOOP_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...body, client_id: c.id, client_secret: c.secret }),
    cache: "no-store",
  });
  if (!res.ok) {
    let code = "token_error";
    try {
      code = ((await res.json()) as { error?: string }).error ?? code;
    } catch {
      /* cuerpo no JSON */
    }
    // Nunca se registra el cuerpo (puede contener fragmentos de token)
    throw new WhoopAuthError(res.status, code, `WHOOP token endpoint ${res.status} (${code})`);
  }
  return (await res.json()) as TokenResponse;
}

export const exchangeCode = (code: string, f: typeof fetch = fetch) =>
  tokenRequest({ grant_type: "authorization_code", code, redirect_uri: whoopRedirectUri() }, f);

/** WHOOP rota el refresh token en cada refresco: el nuevo par debe guardarse de inmediato. */
export const refreshTokens = (refreshToken: string, f: typeof fetch = fetch) =>
  tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken, scope: "offline" }, f);
