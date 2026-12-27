"use client";

import { useState } from "react";
import { FlaskConical } from "lucide-react";

export function DemoButton({ primary }: { primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={`btn ${primary ? "btn-primary" : ""}`}
      style={{ width: "100%", justifyContent: "center", minHeight: 46 }}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await fetch("/api/demo", { method: "POST" });
        if (r.ok) window.location.assign("/app");
        else setBusy(false);
      }}
    >
      <FlaskConical size={16} /> Explorar con datos de demostración
    </button>
  );
}
