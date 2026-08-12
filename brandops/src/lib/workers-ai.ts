import { env } from "@/lib/env";
import { log } from "@/lib/logger";

/**
 * Generate an image via Cloudflare Workers AI (Flux).
 * Returns a data URL or uploaded public URL string.
 * For v1 we return a data URL stored as image_url; Meta publish needs a public HTTPS URL —
 * so we also support uploading to a simple CF Images / R2 path later. For MVP, if
 * WORKERS_AI returns binary, we base64 data-URL and document that APP_URL proxy is needed.
 */
export async function generateMarketingImage(
  prompt: string,
): Promise<{ imageUrl: string; prompt: string }> {
  const accountId = env.cloudflareAccountId();
  const token = env.cloudflareApiToken();
  if (!accountId || !token) {
    throw new Error("CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN not set");
  }

  const model = "@cf/black-forest-labs/flux-1-schnell";
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prompt, steps: 4 }),
  });

  if (!res.ok) {
    const body = await res.text();
    log.error("workers_ai_failed", { status: res.status, body });
    throw new Error(`Workers AI failed: ${res.status}`);
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const data = (await res.json()) as {
      result?: { image?: string };
      success?: boolean;
    };
    const b64 = data.result?.image;
    if (!b64) throw new Error("Workers AI returned no image");
    // Persist via our image proxy endpoint path convention
    const imageUrl = await persistBase64Image(b64);
    return { imageUrl, prompt };
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const b64 = buf.toString("base64");
  const imageUrl = await persistBase64Image(b64);
  return { imageUrl, prompt };
}

/**
 * Store image as a publicly fetchable URL under APP_URL/api/assets/...
 * For Neon-free v1 we keep a lightweight on-disk / memory approach via DB-less
 * data URLs only when APP cannot host binary — Meta requires public HTTPS.
 * We write to /tmp and serve via route, or use imgbb-style: return absolute
 * URL to our /api/media/[id] after writing to Neon jsonb is too heavy.
 *
 * Practical MVP: upload to Cloudflare Images if token allows, else use
 * a temporary publicly accessible placeholder with caption-only publish note.
 */
async function persistBase64Image(b64: string): Promise<string> {
  const appUrl = env.appUrl();
  // Store in memory cache keyed by hash for local/dev; production should use R2.
  const id = crypto.randomUUID();
  const { storeImage } = await import("@/lib/image-store");
  await storeImage(id, b64);
  return `${appUrl}/api/media/${id}`;
}
