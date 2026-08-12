import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  assertCsrf,
  createSessionToken,
  hashPassword,
  setSessionCookie,
} from "@/lib/auth";

const bodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  try {
    assertCsrf(req);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const db = getDb();
  const email = parsed.data.email.toLowerCase().trim();

  // Single owner: block second registration if a user already exists
  const existingUsers = await db.select({ id: schema.users.id }).from(schema.users).limit(1);
  if (existingUsers.length > 0) {
    return NextResponse.json(
      { error: "This BrandOps instance already has an owner. Sign in instead." },
      { status: 403 },
    );
  }

  const [dup] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);
  if (dup) {
    return NextResponse.json({ error: "Email already registered" }, { status: 409 });
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const [user] = await db
    .insert(schema.users)
    .values({ email, passwordHash })
    .returning();

  const token = await createSessionToken(user.id, user.email);
  await setSessionCookie(token);

  return NextResponse.json({ id: user.id, email: user.email });
}
