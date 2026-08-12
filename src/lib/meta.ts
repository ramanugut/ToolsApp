import { createHmac, timingSafeEqual } from "crypto";
import { decrypt, encrypt } from "@/lib/crypto";
import { appUrl } from "@/lib/env";

const GRAPH = "https://graph.facebook.com/v21.0";

export type MetaTokenBundle = {
  accessToken: string;
  expiresAt?: Date | null;
  pageId?: string | null;
  igUserId?: string | null;
  scopes?: string | null;
};

export function metaOAuthUrl(state: string): string {
  const appId = process.env.META_APP_ID;
  const redirect =
    process.env.META_REDIRECT_URI ?? `${appUrl()}/api/meta/oauth/callback`;
  if (!appId) throw new Error("META_APP_ID is not set");

  const scopes = [
    "instagram_basic",
    "instagram_content_publish",
    "instagram_manage_comments",
    "instagram_manage_messages",
    "pages_show_list",
    "pages_read_engagement",
    "business_management",
  ].join(",");

  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirect,
    state,
    scope: scopes,
    response_type: "code",
  });
  return `https://www.facebook.com/v21.0/dialog/oauth?${params}`;
}

export async function exchangeCodeForToken(code: string) {
  const appId = process.env.META_APP_ID!;
  const secret = process.env.META_APP_SECRET!;
  const redirect =
    process.env.META_REDIRECT_URI ?? `${appUrl()}/api/meta/oauth/callback`;

  const shortUrl = new URL(`${GRAPH}/oauth/access_token`);
  shortUrl.searchParams.set("client_id", appId);
  shortUrl.searchParams.set("client_secret", secret);
  shortUrl.searchParams.set("redirect_uri", redirect);
  shortUrl.searchParams.set("code", code);

  const shortRes = await fetch(shortUrl);
  const shortJson = (await shortRes.json()) as {
    access_token?: string;
    error?: { message: string };
  };
  if (!shortJson.access_token) {
    throw new Error(shortJson.error?.message ?? "Meta token exchange failed");
  }

  // Long-lived user token
  const longUrl = new URL(`${GRAPH}/oauth/access_token`);
  longUrl.searchParams.set("grant_type", "fb_exchange_token");
  longUrl.searchParams.set("client_id", appId);
  longUrl.searchParams.set("client_secret", secret);
  longUrl.searchParams.set("fb_exchange_token", shortJson.access_token);

  const longRes = await fetch(longUrl);
  const longJson = (await longRes.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: { message: string };
  };
  if (!longJson.access_token) {
    throw new Error(longJson.error?.message ?? "Long-lived token exchange failed");
  }

  const expiresAt = longJson.expires_in
    ? new Date(Date.now() + longJson.expires_in * 1000)
    : null;

  return { accessToken: longJson.access_token, expiresAt };
}

export async function resolveIgAccount(userToken: string) {
  const pagesRes = await fetch(
    `${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${encodeURIComponent(userToken)}`,
  );
  const pagesJson = (await pagesRes.json()) as {
    data?: Array<{
      id: string;
      name: string;
      access_token: string;
      instagram_business_account?: { id: string };
    }>;
    error?: { message: string };
  };
  if (pagesJson.error) throw new Error(pagesJson.error.message);

  const page = pagesJson.data?.find((p) => p.instagram_business_account?.id);
  if (!page?.instagram_business_account?.id) {
    throw new Error(
      "No Facebook Page with a linked Instagram professional account found",
    );
  }

  return {
    pageId: page.id,
    pageAccessToken: page.access_token,
    igUserId: page.instagram_business_account.id,
  };
}

export function encryptToken(token: string) {
  return encrypt(token);
}

export function decryptToken(encrypted: string) {
  return decrypt(encrypted);
}

/** SocialPublisher interface — Instagram Graph publish. */
export interface SocialPublisher {
  publishImage(input: {
    igUserId: string;
    accessToken: string;
    imageUrl: string;
    caption: string;
  }): Promise<{ creationId: string; mediaId: string }>;
}

export class InstagramPublisher implements SocialPublisher {
  async publishImage(input: {
    igUserId: string;
    accessToken: string;
    imageUrl: string;
    caption: string;
  }) {
    const createRes = await fetch(
      `${GRAPH}/${input.igUserId}/media`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_url: input.imageUrl,
          caption: input.caption,
          access_token: input.accessToken,
        }),
      },
    );
    const createJson = (await createRes.json()) as {
      id?: string;
      error?: { message: string };
    };
    if (!createJson.id) {
      throw new Error(createJson.error?.message ?? "IG media container failed");
    }

    const pubRes = await fetch(`${GRAPH}/${input.igUserId}/media_publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        creation_id: createJson.id,
        access_token: input.accessToken,
      }),
    });
    const pubJson = (await pubRes.json()) as {
      id?: string;
      error?: { message: string };
    };
    if (!pubJson.id) {
      throw new Error(pubJson.error?.message ?? "IG media publish failed");
    }

    return { creationId: createJson.id, mediaId: pubJson.id };
  }
}

export async function replyToComment(input: {
  commentId: string;
  message: string;
  accessToken: string;
}) {
  const res = await fetch(`${GRAPH}/${input.commentId}/replies`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: input.message,
      access_token: input.accessToken,
    }),
  });
  const json = (await res.json()) as { id?: string; error?: { message: string } };
  if (!json.id) throw new Error(json.error?.message ?? "Comment reply failed");
  return json.id;
}

export async function sendIgMessage(input: {
  igUserId: string;
  recipientId: string;
  message: string;
  accessToken: string;
}) {
  const res = await fetch(`${GRAPH}/${input.igUserId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipient: { id: input.recipientId },
      message: { text: input.message },
      access_token: input.accessToken,
    }),
  });
  const json = (await res.json()) as {
    message_id?: string;
    error?: { message: string };
  };
  if (!json.message_id) {
    throw new Error(json.error?.message ?? "IG DM send failed");
  }
  return json.message_id;
}

export async function refreshLongLivedToken(token: string) {
  const appId = process.env.META_APP_ID!;
  const secret = process.env.META_APP_SECRET!;
  const url = new URL(`${GRAPH}/oauth/access_token`);
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("client_secret", secret);
  url.searchParams.set("fb_exchange_token", token);
  const res = await fetch(url);
  const json = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: { message: string };
  };
  if (!json.access_token) {
    throw new Error(json.error?.message ?? "Token refresh failed");
  }
  return {
    accessToken: json.access_token,
    expiresAt: json.expires_in
      ? new Date(Date.now() + json.expires_in * 1000)
      : null,
  };
}

export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const secret = process.env.META_APP_SECRET;
  if (!secret) return false;
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected =
    "sha256=" +
    createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  try {
    return timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(signatureHeader),
    );
  } catch {
    return false;
  }
}

/** Rough remaining IG publish budget (hard limit 100 / 24h). */
export function remainingPublishQuota(publishedLast24h: number) {
  return Math.max(0, 100 - publishedLast24h);
}
