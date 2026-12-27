import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Pulso · Inteligencia personal de salud", template: "%s · Pulso" },
  description: "Panel personal de salud y rendimiento basado en WHOOP. Multiusuario, con modo demo.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f2f2f7" }, { media: "(prefers-color-scheme: dark)", color: "#000000" }],
};

// Aplica plantilla/tema guardados antes de pintar para evitar parpadeos. Solo lee preferencias de apariencia.
const bootScript = `try{var u=JSON.parse(localStorage.getItem('pulso-ui')||'{}');var d=document.documentElement;d.dataset.tpl=u.template||'visual';var th=u.theme||'system';d.dataset.theme=th==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):th;d.dataset.density=u.density||'comfortable';d.lang=u.locale||'es'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" data-tpl="visual" data-theme="light" data-density="comfortable" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
