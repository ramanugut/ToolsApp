/**
 * Cloudflare Workers AI — Flux image generation.
 * Uses the REST API so it works from Node/local and Cloudflare alike.
 */

export async function generateMarketingImage(prompt: string): Promise<{
  imageBase64: string;
  contentType: string;
}> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !token) {
    throw new Error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required");
  }

  const model = "@cf/black-forest-labs/flux-1-schnell";
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: `${prompt}. High quality marketing photography, clean composition, no text, no watermark.`,
      steps: 4,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Workers AI image failed (${res.status}): ${text.slice(0, 300)}`);
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const json = (await res.json()) as {
      result?: { image?: string };
      success?: boolean;
    };
    const image = json.result?.image;
    if (!image) throw new Error("Workers AI returned no image");
    return { imageBase64: image, contentType: "image/jpeg" };
  }

  const buf = Buffer.from(await res.arrayBuffer());
  return { imageBase64: buf.toString("base64"), contentType: contentType || "image/png" };
}

/**
 * Persist generated image as a data URL for v1 (no object storage on free tier).
 * Instagram Graph requires a publicly reachable URL — for local/dev we expose via /api/media.
 */
export function toDataUrl(base64: string, contentType: string) {
  return `data:${contentType};base64,${base64}`;
}
