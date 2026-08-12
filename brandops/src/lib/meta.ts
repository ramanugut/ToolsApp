import { createHmac, timingSafeEqual } from "crypto";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";

function graphBase() {
  return `https://graph.facebook.com/${env.metaGraphVersion()}`;
}

export function metaOAuthUrl(state: string) {
  const appId = env.metaAppId();
  if (!appId) throw new Error("META_APP_ID is not set");
  const redirect = encodeURIComponent(env.metaRedirectUri());
  // Instagram-first scopes; keep least privilege for content + inbox
  const scope = [
    "instagram_basic",
    "instagram_content_publish",
    "instagram_manage_comments",
    "instagram_manage_messages",
    "pages_show_list",
    "pages_read_engagement",
    "business_management",
  ].join(",");
  return `https://www.facebook.com/${env.metaGraphVersion()}/dialog/oauth?client_id=${appId}&redirect_uri=${redirect}&state=${encodeURIComponent(state)}&scope=${scope}&response_type=code`;
}

export async function exchangeCodeForToken(code: string) {
  const appId = env.metaAppId();
  const secret = env.metaAppSecret();
  if (!appId || !secret) throw new Error("Meta app credentials missing");
  const url = new URL(`${graphBase()}/oauth/access_token`);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("client_secret", secret);
  url.searchParams.set("redirect_uri", env.metaRedirectUri());
  url.searchParams.set("code", code);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Meta token exchange failed: ${res.status}`);
  return (await res.json()) as {
    access_token: string;
    token_type: string;
    expires_in?: number;
  };
}

export async function exchangeLongLivedToken(shortLived: string) {
  const appId = env.metaAppId();
  const secret = env.metaAppSecret();
  if (!appId || !secret) throw new Error("Meta app credentials missing");
  const url = new URL(`${graphBase()}/oauth/access_token`);
  url.searchParams.set("grant_type", "fb_exchange_token");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("client_secret", secret);
  url.searchParams.set("fb_exchange_token", shortLived);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Meta long-lived exchange failed: ${res.status}`);
  return (await res.json()) as {
    access_token: string;
    token_type: string;
    expires_in?: number;
  };
}

export async function fetchIgBusinessAccount(userToken: string) {
  // Get pages then linked IG business account
  const pagesRes = await fetch(
    `${graphBase()}/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${encodeURIComponent(userToken)}`,
  );
  if (!pagesRes.ok) throw new Error("Failed to list Facebook Pages");
  const pages = (await pagesRes.json()) as {
    data?: Array<{
      id: string;
      name: string;
      access_token: string;
      instagram_business_account?: { id: string };
    }>;
  };
  const page = pages.data?.find((p) => p.instagram_business_account?.id);
  if (!page?.instagram_business_account?.id) {
    throw new Error(
      "No Instagram professional account linked to a Facebook Page",
    );
  }
  return {
    pageId: page.id,
    pageAccessToken: page.access_token,
    igUserId: page.instagram_business_account.id,
  };
}

export async function refreshPageTokenIfNeeded(input: {
  token: string;
  expiresAt: Date | null;
}): Promise<{ token: string; expiresAt: Date | null; refreshed: boolean }> {
  if (!input.expiresAt) return { ...input, refreshed: false };
  const msLeft = input.expiresAt.getTime() - Date.now();
  // Refresh when < 7 days remain (long-lived ~60 days)
  if (msLeft > 7 * 24 * 60 * 60 * 1000) {
    return { ...input, refreshed: false };
  }
  try {
    const long = await exchangeLongLivedToken(input.token);
    return {
      token: long.access_token,
      expiresAt: long.expires_in
        ? new Date(Date.now() + long.expires_in * 1000)
        : null,
      refreshed: true,
    };
  } catch (e) {
    log.warn("meta_token_refresh_failed", {
      error: e instanceof Error ? e.message : String(e),
    });
    return { ...input, refreshed: false };
  }
}

/** Instagram content publish: container → publish */
export async function publishInstagramImage(input: {
  igUserId: string;
  accessToken: string;
  imageUrl: string;
  caption: string;
}): Promise<{ containerId: string; mediaId: string }> {
  const createUrl = `${graphBase()}/${input.igUserId}/media`;
  const createRes = await fetch(createUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      image_url: input.imageUrl,
      caption: input.caption,
      access_token: input.accessToken,
    }),
  });
  const createBody = (await createRes.json()) as {
    id?: string;
    error?: { message: string };
  };
  if (!createRes.ok || !createBody.id) {
    throw new Error(
      createBody.error?.message || `IG media create failed: ${createRes.status}`,
    );
  }

  // Poll container until finished (basic)
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const statusRes = await fetch(
      `${graphBase()}/${createBody.id}?fields=status_code&access_token=${encodeURIComponent(input.accessToken)}`,
    );
    const status = (await statusRes.json()) as { status_code?: string };
    if (status.status_code === "FINISHED" || status.status_code === "PUBLISHED") {
      break;
    }
    if (status.status_code === "ERROR") {
      throw new Error("IG media container processing failed");
    }
  }

  const pubRes = await fetch(`${graphBase()}/${input.igUserId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      creation_id: createBody.id,
      access_token: input.accessToken,
    }),
  });
  const pubBody = (await pubRes.json()) as {
    id?: string;
    error?: { message: string };
  };
  if (!pubRes.ok || !pubBody.id) {
    throw new Error(
      pubBody.error?.message || `IG media publish failed: ${pubRes.status}`,
    );
  }
  return { containerId: createBody.id, mediaId: pubBody.id };
}

export async function publishFacebookPagePhoto(input: {
  pageId: string;
  accessToken: string;
  imageUrl: string;
  caption: string;
}): Promise<{ postId: string }> {
  const res = await fetch(`${graphBase()}/${input.pageId}/photos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: input.imageUrl,
      caption: input.caption,
      access_token: input.accessToken,
    }),
  });
  const body = (await res.json()) as {
    id?: string;
    post_id?: string;
    error?: { message: string };
  };
  if (!res.ok) {
    throw new Error(body.error?.message || `FB photo publish failed: ${res.status}`);
  }
  return { postId: body.post_id || body.id || "" };
}

export async function replyToIgComment(input: {
  commentId: string;
  message: string;
  accessToken: string;
}) {
  const res = await fetch(`${graphBase()}/${input.commentId}/replies`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: input.message,
      access_token: input.accessToken,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`IG comment reply failed: ${res.status} ${body}`);
  }
  return res.json();
}

export async function sendIgDm(input: {
  igUserId: string;
  recipientId: string;
  message: string;
  accessToken: string;
}) {
  const res = await fetch(`${graphBase()}/${input.igUserId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipient: { id: input.recipientId },
      message: { text: input.message },
      access_token: input.accessToken,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`IG DM send failed: ${res.status} ${body}`);
  }
  return res.json();
}

/** Verify X-Hub-Signature-256 from Meta webhooks */
export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
): boolean {
  const secret = env.metaAppSecret();
  if (!secret || !signatureHeader) return false;
  const expected =
    "sha256=" +
    createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(signatureHeader);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
