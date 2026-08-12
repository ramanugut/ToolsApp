import { and, eq } from "drizzle-orm";
import { inngest } from "@/inngest/client";
import { getDb, schema } from "@/db";
import { log } from "@/lib/logger";

export const inboxIngest = inngest.createFunction(
  {
    id: "inbox-ingest",
    retries: 2,
    triggers: [{ event: "inbox/ingest" }],
  },
  async ({ event, step }) => {
    const data = event.data;

    const messageId = await step.run("upsert-conversation-message", async () => {
      const db = getDb();

      // Idempotent on external message id
      if (data.externalMessageId) {
        const existing = await db.query.messages.findFirst({
          where: eq(schema.messages.externalMessageId, data.externalMessageId),
        });
        if (existing) return existing.id;
      }

      let conversation = await db.query.conversations.findFirst({
        where: and(
          eq(schema.conversations.brandId, data.brandId),
          eq(schema.conversations.externalThreadId, data.externalThreadId),
        ),
      });

      if (!conversation) {
        const [created] = await db
          .insert(schema.conversations)
          .values({
            brandId: data.brandId,
            platform: data.platform,
            externalThreadId: data.externalThreadId,
            customerName: data.customerName,
            customerHandle: data.customerHandle,
            status: "open",
            lastMessageAt: new Date(),
          })
          .returning();
        conversation = created;
      } else {
        await db
          .update(schema.conversations)
          .set({
            lastMessageAt: new Date(),
            customerName: data.customerName ?? conversation.customerName,
            customerHandle: data.customerHandle ?? conversation.customerHandle,
            status:
              conversation.status === "closed" ? "open" : conversation.status,
          })
          .where(eq(schema.conversations.id, conversation.id));
      }

      const [msg] = await db
        .insert(schema.messages)
        .values({
          conversationId: conversation.id,
          direction: "in",
          body: data.body,
          externalMessageId: data.externalMessageId,
          intent: "unknown",
        })
        .returning();

      log.info("inbox_ingested", {
        conversationId: conversation.id,
        messageId: msg.id,
      });
      return msg.id;
    });

    await step.sendEvent("triage", {
      name: "agent/triage_reply",
      data: { messageId },
    });

    return { messageId };
  },
);
