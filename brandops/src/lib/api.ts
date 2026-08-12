import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import type { Brand } from "@/db/schema";

export function json<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function requireSessionUser() {
  const user = await requireUser();
  if (!user?.id) {
    return { user: null, response: error("Unauthorized", 401) };
  }
  return { user, response: null };
}

export async function getOwnerBrand(
  userId: string,
): Promise<Brand | undefined> {
  const db = getDb();
  return db.query.brands.findFirst({
    where: eq(schema.brands.userId, userId),
  });
}

/** CSRF: require same-origin or matching Origin/Referer for mutating routes */
export function assertCsrf(req: Request): NextResponse | null {
  const appUrl = (
    process.env.APP_URL ||
    process.env.NEXTAUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  if (!origin && !referer) {
    // Allow server-to-server (Inngest, cron, webhooks) without Origin
    return null;
  }
  const allowed = new URL(appUrl).origin;
  if (origin && origin !== allowed) {
    return error("CSRF check failed", 403);
  }
  if (!origin && referer) {
    try {
      if (new URL(referer).origin !== allowed) {
        return error("CSRF check failed", 403);
      }
    } catch {
      return error("CSRF check failed", 403);
    }
  }
  return null;
}
