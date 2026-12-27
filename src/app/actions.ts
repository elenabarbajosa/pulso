"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { signIn, signOut } from "@/auth";
import { hasAuth } from "@/lib/server/env";
import { DEMO_COOKIE } from "@/lib/server/session";

export async function signInGoogle() {
  if (!hasAuth()) redirect("/login?error=noauth");
  await signIn("google", { redirectTo: "/app" });
}

export async function doSignOut() {
  (await cookies()).delete(DEMO_COOKIE);
  if (!hasAuth()) redirect("/login");
  await signOut({ redirectTo: "/login" });
}
