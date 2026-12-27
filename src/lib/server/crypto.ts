import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface Sealed {
  v: 1;
  iv: string;
  tag: string;
  ct: string;
}

function keyFrom(raw: string | undefined): Buffer {
  if (!raw) throw new Error("TOKEN_ENCRYPTION_KEY no configurada");
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY debe ser de 32 bytes en base64 (openssl rand -base64 32)");
  return buf;
}

/** AES-256-GCM. `aad` liga el cifrado a un contexto (p. ej. el ID de usuario) para impedir copiar blobs entre usuarios. */
export function seal(plain: string, aad: string, rawKey = process.env.TOKEN_ENCRYPTION_KEY): Sealed {
  const key = keyFrom(rawKey);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return { v: 1, iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), ct: ct.toString("base64") };
}

export function open(s: Sealed, aad: string, rawKey = process.env.TOKEN_ENCRYPTION_KEY): string {
  const key = keyFrom(rawKey);
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(s.iv, "base64"));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(Buffer.from(s.tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(s.ct, "base64")), d.final()]).toString("utf8");
}

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export const hmacBase64 = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("base64");
