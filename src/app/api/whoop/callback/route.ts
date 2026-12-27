import { NextResponse } from "next/server";
import { appUrl } from "@/lib/server/env";
import { getSessionUser } from "@/lib/server/session";
import { getStorage, K } from "@/lib/server/storage";
import { exchangeCode, WHOOP_API } from "@/lib/server/whoop/oauth";
import { fromResponse, saveTokens } from "@/lib/server/whoop/tokens";
import { emptySync, getSyncMeta } from "@/lib/server/users";

export const dynamic = "force-dynamic";

const back = (q: string) => NextResponse.redirect(`${appUrl()}/app/settings?whoop=${q}`);

export async function GET(req: Request) {
  const url = new URL(req.url);
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(`${appUrl()}/login`);
  if (url.searchParams.get("error")) return back("denied");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state.length > 200) return back("error");

  const s = getStorage();
  const stored = await s.get<{ uid: string }>(K.oauthState(state));
  await s.del(K.oauthState(state)); // un solo uso
  if (!stored || stored.uid !== user.id) return back("error"); // state inexistente, caducado o de otro usuario

  try {
    const tokens = fromResponse(await exchangeCode(code));
    if (!tokens.refreshToken) return back("norefresh"); // sin `offline` no habría sincronización continua
    await saveTokens(user.id, tokens);

    // Identificador WHOOP del usuario → para enrutar webhooks al usuario interno correcto
    let whoopUserId: string | null = null;
    try {
      const r = await fetch(`${WHOOP_API}/v2/user/profile/basic`, { headers: { Authorization: `Bearer ${tokens.accessToken}` }, cache: "no-store" });
      if (r.ok) whoopUserId = String(((await r.json()) as { user_id: number | string }).user_id);
    } catch {
      /* el perfil es opcional */
    }
    if (whoopUserId) await s.set(K.idxWhoop(whoopUserId), user.id);

    const prev = await getSyncMeta(user.id);
    await s.set(K.sync(user.id), {
      ...emptySync(),
      backfillOldest: prev.backfillOldest,
      backfillDone: prev.backfillDone,
      state: "connected",
      whoopUserId,
      connectedAt: new Date().toISOString(),
      scopes: tokens.scope.split(/[ ,]+/).filter(Boolean),
    });
    return back("connected");
  } catch {
    return back("error");
  }
}
