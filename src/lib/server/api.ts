import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { appUrl } from "./env";
import { rateLimit } from "./ratelimit";
import { requireUser, sameOrigin } from "./session";
import { StorageNotConfigured } from "./storage";
import type { PublicUser } from "../types";

export const json = (body: unknown, status = 200, headers?: Record<string, string>) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export const fail = (status: number, error: string) => json({ error }, status);

export interface GuardOpts {
  scope: string;
  max: number;
  windowSec: number;
  mutating?: boolean;
}

/** Autenticación + origen + límite de uso. Devuelve el usuario de la SESIÓN (nunca de la petición). */
export async function guard(req: Request, o: GuardOpts): Promise<{ user: PublicUser } | { res: NextResponse }> {
  const a = await requireUser();
  if ("res" in a) return a;
  if (o.mutating && !sameOrigin(req, appUrl())) return { res: fail(403, "Origen no permitido") };
  const rl = await rateLimit(o.scope, a.user.id, o.max, o.windowSec);
  if (!rl.ok) return { res: json({ error: "Demasiadas peticiones" }, 429, { "Retry-After": String(rl.retryAfter) }) };
  return a;
}

/** Lee el cuerpo con tope de tamaño y lo valida con Zod. */
export async function readBody<T extends z.ZodType>(req: Request, schema: T, maxBytes = 200_000): Promise<{ data: z.infer<T> } | { res: NextResponse }> {
  const text = await req.text();
  if (text.length > maxBytes) return { res: fail(413, "Cuerpo demasiado grande") };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { res: fail(400, "JSON no válido") };
  }
  const r = schema.safeParse(raw);
  if (!r.success) return { res: fail(400, "Datos no válidos") };
  return { data: r.data };
}

/** Respuesta de error segura: no filtra detalles internos. */
export function safeError(e: unknown, ctx: string) {
  if (e instanceof StorageNotConfigured) return fail(503, "Almacenamiento no configurado");
  const msg = e instanceof Error ? e.message : "error";
  console.error(`[api:${ctx}]`, msg);
  return fail(500, "Error interno");
}
