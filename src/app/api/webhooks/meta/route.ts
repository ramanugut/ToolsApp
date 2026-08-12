import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { env } from "@/lib/env";
import { verifyMetaSignature } from "@/lib/meta";
import { inngest } from "@/inngest/client";
import { log } from "@/lib/logger";
import { json } from "@/lib/api";

/** Meta webhook verification */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (
    mode === "subscribe" &&
    token &&
    token === env.metaWebhookVerifyToken()
  ) {
    return new Response(challenge ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-hub-signature-256");
  if (env.metaAppSecret() && !verifyMetaSignature(raw, sig)) {
    return new Response("Invalid signature", { status: 401 });
  }

  let payload: {
    entry?: Array<{
      id?: string;
      changes?: Array<{
        field?: string;
        value?: {
          id?: string;
          text?: string;
          from?: { id?: string; username?: string };
          media?: { id?: string };
        };
      }>;
      messaging?: Array<{
        sender?: { id?: string };
        message?: { mid?: string; text?: string };
      }>;
    }>;
  };

  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  const db = getDb();
  // Map webhook page/ig id → brand via social_accounts
  const accounts = await db.query.socialAccounts.findMany({
    where: eq(schema.socialAccounts.platform, "instagram"),
  });

  for (const entry of payload.entry ?? []) {
    const account =
      accounts.find(
        (a) => a.igUserId === entry.id || a.pageId === entry.id,
      ) ?? accounts[0];
    if (!account) continue;

    for (const change of entry.changes ?? []) {
      if (change.field === "comments" && change.value?.text) {
        const commentId = change.value.id ?? crypto.randomUUID();
        await inngest.send({
          name: "inbox/ingest",
          data: {
            brandId: account.brandId,
            platform: "instagram",
            externalThreadId: `comment:${commentId}`,
            externalMessageId: commentId,
            customerHandle: change.value.from?.username,
            customerName: change.value.from?.username,
            body: change.value.text,
            kind: "comment",
          },
        });
      }
    }

    for (const msg of entry.messaging ?? []) {
      if (!msg.message?.text || !msg.sender?.id) continue;
      await inngest.send({
        name: "inbox/ingest",
        data: {
          brandId: account.brandId,
          platform: "instagram",
          externalThreadId: `dm:${msg.sender.id}`,
          externalMessageId: msg.message.mid,
          body: msg.message.text,
          kind: "dm",
        },
      });
    }
  }

  log.info("meta_webhook_processed");
  return json({ ok: true });
}
