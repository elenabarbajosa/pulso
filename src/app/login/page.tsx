import { redirect } from "next/navigation";
import { Activity } from "lucide-react";
import { allowDemo, capabilities } from "@/lib/server/env";
import { resolveMode } from "@/lib/server/session";
import { signInGoogle } from "../actions";
import { DemoButton } from "./demo-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Acceso" };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const m = await resolveMode();
  if (m.mode !== "anon") redirect("/app");
  const caps = capabilities();
  const { error } = await searchParams;
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 20 }}>
      <div className="card rise" style={{ width: "min(100%, 440px)", padding: 28, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 38, height: 38, borderRadius: 12, background: "var(--accent)", color: "var(--accent-fg)", display: "grid", placeItems: "center" }}><Activity size={22} /></span>
          <span className="head" style={{ fontSize: 24, fontWeight: 700 }}>Pulso</span>
        </div>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 650, margin: 0 }}>Tu inteligencia personal de salud</h1>
          <p className="muted" style={{ marginTop: 6, lineHeight: 1.5 }}>Recuperación, sueño y rendimiento de tu WHOOP en un panel que tú configuras. Tus datos son tuyos: puedes exportarlos o borrarlos cuando quieras.</p>
        </div>
        {error && (
          <p role="alert" className="chip chip-bad" style={{ borderRadius: 10, padding: "8px 12px", whiteSpace: "normal" }}>
            {error === "noauth" ? "El acceso con cuenta aún no está configurado en este servidor." : "No se pudo iniciar sesión. Si el registro es solo por invitación, comprueba que tu correo esté invitado."}
          </p>
        )}
        {caps.auth ? (
          <form action={signInGoogle}>
            <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center", minHeight: 46 }} type="submit">Continuar con Google</button>
          </form>
        ) : (
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>Inicio de sesión no configurado: faltan <code>AUTH_SECRET</code>, <code>AUTH_GOOGLE_ID</code> y <code>AUTH_GOOGLE_SECRET</code> (consulta el README). Mientras tanto puedes explorar la aplicación con datos ficticios.</p>
        )}
        {allowDemo() && <DemoButton primary={!caps.auth} />}
        {caps.invite && <p className="muted" style={{ fontSize: 12 }}>Registro solo por invitación.</p>}
        <p className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>Pulso no es un producto sanitario: no diagnostica ni sustituye el consejo médico. No está afiliado a WHOOP, Inc.</p>
      </div>
    </main>
  );
}
