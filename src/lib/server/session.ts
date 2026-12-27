import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { allowDemo, hasAuth } from "./env";
import { getProfile } from "./users";
import type { PublicUser } from "../types";

export const DEMO_COOKIE = "pulso_demo";

/** Usuario autenticado según la sesión del servidor. NUNCA se acepta un ID de usuario enviado por el navegador. */
export async function getSessionUser(): Promise<PublicUser | null> {
  if (!hasAuth()) return null;
  try {
    const s = await auth();
    if (!s?.user?.id) return null;
    // Sesión de una cuenta ya eliminada → se trata como no autenticada (evita recrear datos huérfanos)
    if (!(await getProfile(s.user.id))) return null;
    return { id: s.user.id, name: s.user.name ?? "Usuario", email: s.user.email ?? null };
  } catch {
    return null;
  }
}

export type AppMode = { mode: "real"; user: PublicUser } | { mode: "demo" } | { mode: "anon" };

/** Modo de la app: el demo solo se activa con cookie explícita y si está permitido. */
export async function resolveMode(): Promise<AppMode> {
  const jar = await cookies();
  if (allowDemo() && jar.get(DEMO_COOKIE)?.value === "1") return { mode: "demo" };
  const user = await getSessionUser();
  return user ? { mode: "real", user } : { mode: "anon" };
}

export const unauthorized = () => NextResponse.json({ error: "No autenticado" }, { status: 401 });

/** Para rutas API de datos reales: devuelve el usuario o una respuesta 401. El modo demo NO da acceso a /api de datos. */
export async function requireUser(): Promise<{ user: PublicUser } | { res: NextResponse }> {
  const user = await getSessionUser();
  return user ? { user } : { res: unauthorized() };
}

/** Comprobación de origen para mutaciones (defensa CSRF adicional a SameSite). */
export function sameOrigin(req: Request, appOrigin: string): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // peticiones same-origin de navegador sin Origin (GET) o herramientas
  try {
    return new URL(origin).origin === new URL(appOrigin).origin;
  } catch {
    return false;
  }
}
