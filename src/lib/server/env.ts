import "server-only";

const e = (k: string) => process.env[k]?.trim() || undefined;

export const isProd = () => process.env.NODE_ENV === "production";

export const appUrl = () => (e("APP_URL") ?? e("AUTH_URL") ?? (e("VERCEL_PROJECT_PRODUCTION_URL") ? `https://${e("VERCEL_PROJECT_PRODUCTION_URL")}` : "http://localhost:3000")).replace(/\/$/, "");

export const hasAuth = () => Boolean(e("AUTH_SECRET") && e("AUTH_GOOGLE_ID") && e("AUTH_GOOGLE_SECRET"));

export const redisCreds = () => {
  const url = e("UPSTASH_REDIS_REST_URL") ?? e("KV_REST_API_URL");
  const token = e("UPSTASH_REDIS_REST_TOKEN") ?? e("KV_REST_API_TOKEN");
  return url && token ? { url, token } : null;
};
export const hasRedis = () => redisCreds() !== null;

export const whoopCreds = () => {
  const id = e("WHOOP_CLIENT_ID");
  const secret = e("WHOOP_CLIENT_SECRET");
  return id && secret ? { id, secret } : null;
};
export const hasWhoop = () => whoopCreds() !== null && Boolean(e("TOKEN_ENCRYPTION_KEY")) && hasRedis();

export const whoopRedirectUri = () => e("WHOOP_REDIRECT_URI") ?? `${appUrl()}/api/whoop/callback`;

/** El demo es 100 % cliente y ficticio. Por defecto solo se ofrece si no hay autenticación configurada. */
export function allowDemo(): boolean {
  const v = e("ALLOW_DEMO");
  if (v === "true") return true;
  if (v === "false") return false;
  return !hasAuth();
}

export const registrationMode = (): "open" | "invite" => (e("REGISTRATION_MODE") === "invite" ? "invite" : "open");
export const allowedEmails = (): string[] =>
  (e("ALLOWED_EMAILS") ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

export const cronSecret = () => e("CRON_SECRET");

/** Resumen NO sensible para la UI (solo booleanos). */
export function capabilities() {
  return {
    auth: hasAuth(),
    redis: hasRedis(),
    whoop: hasWhoop(),
    demo: allowDemo(),
    invite: registrationMode() === "invite",
  };
}
