import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { es } from "../src/lib/i18n/es";
import { en } from "../src/lib/i18n/en";

function walk(d: string, out: string[] = []) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(f) && !p.includes("/i18n/")) out.push(p);
  }
  return out;
}

describe("i18n", () => {
  it("es y en tienen exactamente las mismas claves", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
  });
  it("los marcadores {param} coinciden entre idiomas", () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const k of Object.keys(es)) expect(ph(en[k]), k).toBe(ph(es[k]));
  });
  it("toda clave literal usada con t(\"...\") existe", () => {
    const missing: string[] = [];
    const re = /\bt\(\s*["'`]([a-zA-Z0-9_.\-]+)["'`]/g;
    for (const f of walk("src")) {
      const s = readFileSync(f, "utf8");
      let m: RegExpExecArray | null;
      while ((m = re.exec(s))) if (!(m[1] in es)) missing.push(`${f}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });
});
