import { NextResponse } from "next/server";
import { allowDemo } from "@/lib/server/env";
import { DEMO_COOKIE } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Activa/desactiva el modo demo (solo cookie de preferencia; no concede acceso a ningún dato real). */
export async function POST(req: Request) {
  if (!allowDemo()) return NextResponse.json({ error: "Demo no disponible" }, { status: 403 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DEMO_COOKIE, "1", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 7 });
  void req;
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DEMO_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
