import { and, eq } from "drizzle-orm";
import { jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { appUrl } from "@/lib/env";
import {
  encryptToken,
  exchangeCodeForToken,
  resolveIgAccount,
} from "@/lib/meta";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const err = req.nextUrl.searchParams.get("error");

  if (err) {
    return NextResponse.redirect(
      `${appUrl()}/settings?meta_error=${encodeURIComponent(err)}`,
    );
  }
  if (!code || !state) {
    return NextResponse.redirect(`${appUrl()}/settings?meta_error=missing_code`);
  }

  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {
    return NextResponse.redirect(`${appUrl()}/settings?meta_error=config`);
  }

  let brandId: string;
  try {
    const { payload } = await jwtVerify(
      state,
      new TextEncoder().encode(secret),
    );
    brandId = String(payload.brandId);
  } catch {
    return NextResponse.redirect(`${appUrl()}/settings?meta_error=bad_state`);
  }

  try {
    const { accessToken, expiresAt } = await exchangeCodeForToken(code);
    const ig = await resolveIgAccount(accessToken);
    // Prefer page token for publishing
    const encrypted = encryptToken(ig.pageAccessToken);

    const db = getDb();
    const [existing] = await db
      .select()
      .from(schema.socialAccounts)
      .where(
        and(
          eq(schema.socialAccounts.brandId, brandId),
          eq(schema.socialAccounts.platform, "instagram"),
        ),
      )
      .limit(1);

    if (existing) {
      await db
        .update(schema.socialAccounts)
        .set({
          pageId: ig.pageId,
          igUserId: ig.igUserId,
          accessTokenEncrypted: encrypted,
          tokenExpiresAt: expiresAt,
          status: "connected",
          updatedAt: new Date(),
        })
        .where(eq(schema.socialAccounts.id, existing.id));
    } else {
      await db.insert(schema.socialAccounts).values({
        brandId,
        platform: "instagram",
        pageId: ig.pageId,
        igUserId: ig.igUserId,
        accessTokenEncrypted: encrypted,
        tokenExpiresAt: expiresAt,
        status: "connected",
      });
    }

    return NextResponse.redirect(`${appUrl()}/settings?meta=connected`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "oauth_failed";
    return NextResponse.redirect(
      `${appUrl()}/settings?meta_error=${encodeURIComponent(msg)}`,
    );
  }
}
