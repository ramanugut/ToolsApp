import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare, hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { env } from "@/lib/env";
import { authConfig } from "@/lib/auth.config";

async function ensureOwnerFromEnv() {
  const email = process.env.OWNER_EMAIL;
  const password = process.env.OWNER_PASSWORD;
  if (!email || !password) return;
  const db = getDb();
  const existing = await db.query.users.findFirst({
    where: eq(schema.users.email, email.toLowerCase()),
  });
  if (existing) return;
  const passwordHash = await hash(password, 10);
  await db.insert(schema.users).values({
    email: email.toLowerCase(),
    passwordHash,
  });
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  secret: env.nextAuthSecret() || process.env.AUTH_SECRET,
  providers: [
    Credentials({
      name: "Email & Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        mode: { label: "Mode", type: "text" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email ?? "")
          .trim()
          .toLowerCase();
        const password = String(credentials?.password ?? "");
        const mode = String(credentials?.mode ?? "login");
        if (!email || !password || password.length < 8) return null;

        if (!env.databaseUrl()) {
          if (
            process.env.OWNER_EMAIL &&
            email === process.env.OWNER_EMAIL.toLowerCase() &&
            password === process.env.OWNER_PASSWORD
          ) {
            return { id: "dev-owner", email };
          }
          return null;
        }

        await ensureOwnerFromEnv();
        const db = getDb();

        if (mode === "signup") {
          const count = await db.select().from(schema.users).limit(2);
          if (count.length > 0) {
            return null;
          }
          const passwordHash = await hash(password, 10);
          const [user] = await db
            .insert(schema.users)
            .values({ email, passwordHash })
            .returning();
          return { id: user.id, email: user.email };
        }

        const user = await db.query.users.findFirst({
          where: eq(schema.users.email, email),
        });
        if (!user?.passwordHash) return null;
        const ok = await compare(password, user.passwordHash);
        if (!ok) return null;
        return { id: user.id, email: user.email };
      },
    }),
  ],
});

export async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  return session.user;
}
