import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { inngest } from "@/inngest/client";
import { verifyMetaSignature } from "@/lib/meta";

/** Meta webhook verification (GET). */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("hub.mode");
  const token = req.nextUrl.searchParams.get("hub.verify_token");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");

  if (
    mode === "subscribe" &&
    token &&
    token === process.env.META_WEBHOOK_VERIFY_TOKEN
  ) {
    return new NextResponse(challenge ?? "", { status: 200 });
  }
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const sig = req.headers.get("x-hub-signature-256");

  if (process.env.META_APP_SECRET && !verifyMetaSignature(raw, sig)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let body: MetaWebhook;
  try {
    body = JSON.parse(raw) as MetaWebhook;
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }

  const db = getDb();
  // Single-brand: use the first connected IG account
  const [account] = await db
    .select()
    .from(schema.socialAccounts)
    .where(eq(schema.socialAccounts.platform, "instagram"))
    .limit(1);

  if (!account) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const events: Array<{
    externalThreadId: string;
    externalMessageId?: string;
    body: string;
    customerHandle?: string;
  }> = [];

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field === "comments" && change.value?.text) {
        const commentId = String(change.value.id ?? "");
        events.push({
          externalThreadId: `comment:${commentId}`,
          externalMessageId: commentId,
          body: change.value.text,
          customerHandle: change.value.from?.username,
        });
      }
    }
    for (const messaging of entry.messaging ?? []) {
      const text = messaging.message?.text;
      if (!text) continue;
      const sender = messaging.sender?.id;
      events.push({
        externalThreadId: `dm:${sender}`,
        externalMessageId: messaging.message?.mid,
        body: text,
        customerHandle: sender,
      });
    }
  }

  for (const ev of events) {
    await inngest.send({
      name: "inbox/ingest",
      data: {
        brandId: account.brandId,
        platform: "instagram",
        ...ev,
      },
    });
  }

  return NextResponse.json({ ok: true, ingested: events.length });
}

type MetaWebhook = {
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        id?: string;
        text?: string;
        from?: { username?: string; id?: string };
      };
    }>;
    messaging?: Array<{
      sender?: { id?: string };
      message?: { mid?: string; text?: string };
    }>;
  }>;
};
