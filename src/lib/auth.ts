import { compare, hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { getDb, schema } from "@/db";

const COOKIE_NAME = "brandops_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function secretKey() {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("NEXTAUTH_SECRET is not set");
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string) {
  return hash(password, 12);
}

export async function verifyPassword(password: string, passwordHash: string) {
  return compare(password, passwordHash);
}

export async function createSessionToken(userId: string, email: string) {
  return new SignJWT({ email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifySessionToken(token: string) {
  const { payload } = await jwtVerify(token, secretKey());
  if (!payload.sub) return null;
  return { userId: payload.sub, email: String(payload.email ?? "") };
}

export async function setSessionCookie(token: string) {
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

export async function getSessionFromCookies() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

export async function getSessionFromRequest(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

export async function requireUser() {
  const session = await getSessionFromCookies();
  if (!session) return null;
  const db = getDb();
  const [user] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, session.userId))
    .limit(1);
  return user ?? null;
}

export async function getOwnerBrand(userId: string) {
  const db = getDb();
  const [brand] = await db
    .select()
    .from(schema.brands)
    .where(eq(schema.brands.userId, userId))
    .limit(1);
  return brand ?? null;
}

/** Simple CSRF: require same-origin or matching Origin/Referer for mutating requests. */
export function assertCsrf(req: NextRequest) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;

  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  const app = process.env.APP_URL;

  if (!origin && !referer) {
    // Allow server-to-server (Inngest, cron, webhooks) when no browser origin
    const isInternal =
      req.headers.get("x-brandops-internal") === "1" ||
      req.nextUrl.pathname.startsWith("/api/inngest") ||
      req.nextUrl.pathname.startsWith("/api/webhooks/") ||
      req.nextUrl.pathname.startsWith("/api/cron/");
    if (isInternal) return;
    throw new Error("CSRF: missing Origin/Referer");
  }

  const allowed = app ? new URL(app).origin : null;
  const candidate = origin ?? (referer ? new URL(referer).origin : null);
  if (allowed && candidate && candidate !== allowed) {
    throw new Error("CSRF: origin mismatch");
  }
}
