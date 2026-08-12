import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { inngest } from "@/inngest/client";
import { triageMessage } from "@/lib/groq";
import { logJob } from "@/lib/logger";
import { decryptToken, replyToComment, sendIgMessage } from "@/lib/meta";
import { hotLeadAlert, sendTelegramMessage } from "@/lib/telegram";

export const agentTriageReply = inngest.createFunction(
  {
    id: "agent-triage-reply",
    retries: 2,
    triggers: [{ event: "agent/triage_reply" }],
  },
  async ({ event, step }) => {
    const messageId = event.data.messageId as string;

    const ctx = await step.run("load-context", async () => {
      const db = getDb();
      const [message] = await db
        .select()
        .from(schema.messages)
        .where(eq(schema.messages.id, messageId))
        .limit(1);
      if (!message) throw new Error(`Message not found: ${messageId}`);

      const [conversation] = await db
        .select()
        .from(schema.conversations)
        .where(eq(schema.conversations.id, message.conversationId))
        .limit(1);
      if (!conversation) throw new Error("Conversation missing");

      const [brand] = await db
        .select()
        .from(schema.brands)
        .where(eq(schema.brands.id, conversation.brandId))
        .limit(1);

      const [account] = await db
        .select()
        .from(schema.socialAccounts)
        .where(eq(schema.socialAccounts.brandId, conversation.brandId))
        .limit(1);

      const [settings] = await db
        .select()
        .from(schema.notificationSettings)
        .where(eq(schema.notificationSettings.brandId, conversation.brandId))
        .limit(1);

      return { message, conversation, brand, account, settings };
    });

    if (ctx.message.direction !== "in") {
      return { skipped: true };
    }

    // Already triaged
    if (ctx.message.intent && ctx.message.intent !== "unknown") {
      return { skipped: true, reason: "already_triaged" };
    }

    const triage = await step.run("groq-triage", async () => {
      return triageMessage({
        brandName: ctx.brand?.name ?? "Brand",
        voicePrompt: ctx.brand?.voicePrompt ?? "",
        offer: ctx.brand?.offer ?? "",
        cta: ctx.brand?.cta ?? "",
        message: ctx.message.body,
        customerHandle: ctx.conversation.customerHandle,
      });
    });

    await step.run("persist-triage", async () => {
      const db = getDb();
      await db
        .update(schema.messages)
        .set({
          intent: triage.intent,
          isHotLead: triage.isHotLead,
        })
        .where(eq(schema.messages.id, messageId));

      if (triage.intent === "lead" || triage.isHotLead) {
        await db.insert(schema.leads).values({
          brandId: ctx.conversation.brandId,
          conversationId: ctx.conversation.id,
          messageId,
          score: triage.score,
          stage: triage.isHotLead ? "hot" : "new",
          summary: triage.summary,
        });
      }

      if (triage.isHotLead) {
        await db
          .update(schema.conversations)
          .set({ status: "pending_human" })
          .where(eq(schema.conversations.id, ctx.conversation.id));
      }

      logJob("agent.triage_reply", {
        messageId,
        intent: triage.intent,
        isHotLead: triage.isHotLead,
      });
    });

    if (triage.isHotLead && ctx.settings?.telegramChatId) {
      await step.run("telegram-hot-lead", async () => {
        await sendTelegramMessage(
          ctx.settings!.telegramChatId!,
          hotLeadAlert({
            brandName: ctx.brand?.name ?? "Brand",
            handle: ctx.conversation.customerHandle,
            message: ctx.message.body,
            score: triage.score,
            summary: triage.summary,
          }),
        );
      });
      return { messageId, escalated: true };
    }

    if (triage.autoReply && ctx.account?.accessTokenEncrypted) {
      await step.run("auto-reply", async () => {
        const db = getDb();
        const token = decryptToken(ctx.account!.accessTokenEncrypted);
        let externalId: string | undefined;

        // Thread id may be a comment id or IG-scoped user id
        const thread = ctx.conversation.externalThreadId;
        try {
          if (thread.startsWith("comment:")) {
            externalId = await replyToComment({
              commentId: thread.replace(/^comment:/, ""),
              message: triage.autoReply!,
              accessToken: token,
            });
          } else if (ctx.account!.igUserId) {
            externalId = await sendIgMessage({
              igUserId: ctx.account!.igUserId,
              recipientId: thread.replace(/^dm:/, ""),
              message: triage.autoReply!,
              accessToken: token,
            });
          }
        } catch (err) {
          logJob(
            "agent.triage_reply",
            { messageId },
            err instanceof Error ? err.message : String(err),
          );
        }

        await db.insert(schema.messages).values({
          conversationId: ctx.conversation.id,
          direction: "out",
          body: triage.autoReply!,
          externalMessageId: externalId,
          repliedBy: "agent",
          intent: triage.intent,
        });
      });
    }

    return { messageId, intent: triage.intent, autoReplied: Boolean(triage.autoReply) };
  },
);
