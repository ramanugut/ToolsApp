import { and, eq } from "drizzle-orm";
import { jwtVerify } from "jose";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { env } from "@/lib/env";
import { encrypt } from "@/lib/encryption";
import {
  exchangeCodeForToken,
  exchangeLongLivedToken,
  fetchIgBusinessAccount,
} from "@/lib/meta";
import { getOwnerBrand } from "@/lib/api";

async function upsertSocial(input: {
  brandId: string;
  platform: "instagram" | "facebook";
  pageId: string;
  igUserId: string;
  token: string;
  expiresAt: Date | null;
  scopes: string;
}) {
  const db = getDb();
  const existing = await db.query.socialAccounts.findFirst({
    where: and(
      eq(schema.socialAccounts.brandId, input.brandId),
      eq(schema.socialAccounts.platform, input.platform),
    ),
  });
  const values = {
    pageId: input.pageId,
    igUserId: input.igUserId,
    accessTokenEncrypted: encrypt(input.token),
    tokenExpiresAt: input.expiresAt,
    scopes: input.scopes,
    status: "connected" as const,
    updatedAt: new Date(),
  };
  if (existing) {
    await db
      .update(schema.socialAccounts)
      .set(values)
      .where(eq(schema.socialAccounts.id, existing.id));
  } else {
    await db.insert(schema.socialAccounts).values({
      brandId: input.brandId,
      platform: input.platform,
      ...values,
    });
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const err = url.searchParams.get("error");
  const appUrl = env.appUrl();

  if (err) {
    return NextResponse.redirect(
      `${appUrl}/settings?meta=error&reason=${encodeURIComponent(err)}`,
    );
  }
  if (!code || !state) {
    return NextResponse.redirect(`${appUrl}/settings?meta=missing_code`);
  }

  try {
    const secret = new TextEncoder().encode(
      env.nextAuthSecret() || "dev-secret",
    );
    const { payload } = await jwtVerify(state, secret);
    const userId = String(payload.uid ?? "");
    if (!userId) throw new Error("Invalid state");

    const brand = await getOwnerBrand(userId);
    if (!brand) {
      return NextResponse.redirect(`${appUrl}/onboarding?meta=need_brand`);
    }

    const short = await exchangeCodeForToken(code);
    const long = await exchangeLongLivedToken(short.access_token);
    const ig = await fetchIgBusinessAccount(long.access_token);
    const expiresAt = long.expires_in
      ? new Date(Date.now() + long.expires_in * 1000)
      : null;
    const scopes =
      "instagram_content_publish,instagram_manage_comments,instagram_manage_messages";

    await upsertSocial({
      brandId: brand.id,
      platform: "instagram",
      pageId: ig.pageId,
      igUserId: ig.igUserId,
      token: ig.pageAccessToken,
      expiresAt,
      scopes,
    });

    // Phase 1b: store Facebook Page credentials for optional dual publish
    await upsertSocial({
      brandId: brand.id,
      platform: "facebook",
      pageId: ig.pageId,
      igUserId: ig.igUserId,
      token: ig.pageAccessToken,
      expiresAt,
      scopes,
    });

    return NextResponse.redirect(`${appUrl}/settings?meta=connected`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "oauth_failed";
    return NextResponse.redirect(
      `${appUrl}/settings?meta=error&reason=${encodeURIComponent(msg)}`,
    );
  }
}
