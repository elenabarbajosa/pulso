import { redirect } from "next/navigation";
import { resolveMode } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const m = await resolveMode();
  redirect(m.mode === "anon" ? "/login" : "/app");
}
