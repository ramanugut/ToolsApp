import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { inngest } from "@/inngest/client";
import { logJob } from "@/lib/logger";

export const inboxIngest = inngest.createFunction(
  {
    id: "inbox-ingest",
    retries: 2,
    triggers: [{ event: "inbox/ingest" }],
  },
  async ({ event, step }) => {
    const data = event.data as {
      brandId: string;
      platform: "instagram" | "facebook";
      externalThreadId: string;
      externalMessageId?: string;
      body: string;
      customerName?: string;
      customerHandle?: string;
    };

    const messageId = await step.run("upsert-conversation-message", async () => {
      const db = getDb();

      if (data.externalMessageId) {
        const [existing] = await db
          .select()
          .from(schema.messages)
          .where(eq(schema.messages.externalMessageId, data.externalMessageId))
          .limit(1);
        if (existing) return existing.id;
      }

      let [conversation] = await db
        .select()
        .from(schema.conversations)
        .where(
          and(
            eq(schema.conversations.brandId, data.brandId),
            eq(schema.conversations.externalThreadId, data.externalThreadId),
          ),
        )
        .limit(1);

      if (!conversation) {
        [conversation] = await db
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

      const [message] = await db
        .insert(schema.messages)
        .values({
          conversationId: conversation.id,
          direction: "in",
          body: data.body,
          externalMessageId: data.externalMessageId,
          intent: "unknown",
        })
        .returning();

      logJob("inbox.ingest", {
        conversationId: conversation.id,
        messageId: message.id,
      });
      return message.id;
    });

    await step.sendEvent("triage", {
      name: "agent/triage_reply",
      data: { messageId },
    });

    return { messageId };
  },
);
