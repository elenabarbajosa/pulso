import NextAuth, { type DefaultSession } from "next-auth";
import Google from "next-auth/providers/google";
import { allowedEmails, hasAuth, registrationMode } from "@/lib/server/env";
import { getStorage, K } from "@/lib/server/storage";
import { getOrCreateUser } from "@/lib/server/users";

declare module "next-auth" {
  interface Session {
    user: { id: string } & DefaultSession["user"];
  }
}
declare module "@auth/core/jwt" {
  interface JWT {
    uid?: string;
  }
}

async function isInvited(email: string | null | undefined): Promise<boolean> {
  if (registrationMode() === "open") return true;
  if (!email) return false;
  const e = email.toLowerCase();
  if (allowedEmails().includes(e)) return true;
  try {
    return await getStorage().sismember(K.invites, e);
  } catch {
    return false;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: hasAuth() ? [Google] : [],
  secret: process.env.AUTH_SECRET,
  trustHost: process.env.AUTH_TRUST_HOST === "true" || !!process.env.VERCEL,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return false;
      // Solo cuentas con correo verificado por Google
      if (!(profile as { email_verified?: boolean } | undefined)?.email_verified) return false;
      return isInvited(profile?.email);
    },
    async jwt({ token, account, profile }) {
      if (account && profile) {
        token.uid = await getOrCreateUser({
          provider: account.provider,
          sub: account.providerAccountId,
          email: profile.email ?? null,
          name: profile.name ?? profile.email ?? "Usuario",
        });
      }
      return token;
    },
    async session({ session, token }) {
      if (typeof token.uid === "string") session.user.id = token.uid;
      return session;
    },
  },
});
