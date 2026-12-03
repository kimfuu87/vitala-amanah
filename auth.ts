import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

export const { auth, handlers } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 },
  callbacks: {
    signIn({ profile }) { return profile?.email_verified === true; },
    jwt({ token, account, profile }) {
      if (account?.provider === "google" && profile?.email_verified === true) token.sub = "google:" + account.providerAccountId;
      return token;
    },
    session({ session, token }) {
      if (token.sub && session.user) session.user.id = token.sub;
      return session;
    },
  },
});
