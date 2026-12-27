import { NextResponse } from "next/server";
import { appUrl, hasWhoop } from "@/lib/server/env";
import { randomToken } from "@/lib/server/crypto";
import { getStorage, K } from "@/lib/server/storage";
import { getSessionUser } from "@/lib/server/session";
import { rateLimit } from "@/lib/server/ratelimit";
import { buildAuthUrl } from "@/lib/server/whoop/oauth";

export const dynamic = "force-dynamic";

/** Inicia OAuth 2.0 con WHOOP. `state` aleatorio de un solo uso ligado a la sesión del usuario. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(`${appUrl()}/login`);
  if (!hasWhoop()) return NextResponse.redirect(`${appUrl()}/app/settings?whoop=unavailable`);
  if (!(await rateLimit("whoop-connect", user.id, 10, 300)).ok) return NextResponse.redirect(`${appUrl()}/app/settings?whoop=error`);
  const state = randomToken(24);
  await getStorage().set(K.oauthState(state), { uid: user.id }, { ttlSeconds: 600 });
  return NextResponse.redirect(buildAuthUrl(state));
}
