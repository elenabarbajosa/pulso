import { redirect } from "next/navigation";
import { capabilities } from "@/lib/server/env";
import { resolveMode } from "@/lib/server/session";
import { AppProvider } from "@/components/app-provider";
import { Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const m = await resolveMode();
  if (m.mode === "anon") redirect("/login");
  return (
    <AppProvider mode={m.mode} user={m.mode === "real" ? m.user : null} caps={capabilities()}>
      <Shell>{children}</Shell>
    </AppProvider>
  );
}
