import { eq } from "drizzle-orm";
import { inngest } from "@/inngest/client";
import { getDb, schema } from "@/db";
import { triageMessage } from "@/lib/groq";
import {
  formatHotLeadAlert,
  sendTelegramMessage,
} from "@/lib/telegram";
import { decrypt } from "@/lib/encryption";
import { replyToIgComment, sendIgDm } from "@/lib/meta";
import { log } from "@/lib/logger";

export const agentTriageReply = inngest.createFunction(
  {
    id: "agent-triage-reply",
    retries: 2,
    triggers: [{ event: "agent/triage_reply" }],
  },
  async ({ event, step }) => {
    const { messageId } = event.data;

    const ctx = await step.run("load-context", async () => {
      const db = getDb();
      const message = await db.query.messages.findFirst({
        where: eq(schema.messages.id, messageId),
      });
      if (!message) throw new Error("Message not found");
      if (message.direction !== "in") return null;
      const conversation = await db.query.conversations.findFirst({
        where: eq(schema.conversations.id, message.conversationId),
      });
      if (!conversation) throw new Error("Conversation not found");
      const brand = await db.query.brands.findFirst({
        where: eq(schema.brands.id, conversation.brandId),
      });
      if (!brand) throw new Error("Brand not found");
      return { message, conversation, brand };
    });

    if (!ctx) return { skipped: true };

    const triage = await step.run("classify", async () => {
      return triageMessage({
        brandName: ctx.brand.name,
        voicePrompt: ctx.brand.voicePrompt,
        offer: ctx.brand.offer,
        cta: ctx.brand.cta,
        customerMessage: ctx.message.body,
      });
    });

    // Enforce agent policy hard rules
    const isHot =
      triage.isHotLead ||
      triage.intent === "purchase_ready" ||
      /\b(buy|book|pay|invoice|purchase|contract|refund|legal)\b/i.test(
        ctx.message.body,
      );

    const shouldAuto =
      !isHot &&
      triage.shouldAutoReply &&
      Boolean(triage.reply) &&
      triage.intent !== "purchase_ready";

    await step.run("persist-triage", async () => {
      const db = getDb();
      await db
        .update(schema.messages)
        .set({
          intent: isHot ? "purchase_ready" : triage.intent,
          isHotLead: isHot,
        })
        .where(eq(schema.messages.id, messageId));

      if (isHot || triage.intent === "lead" || triage.intent === "purchase_ready") {
        await db.insert(schema.leads).values({
          brandId: ctx.brand.id,
          conversationId: ctx.conversation.id,
          messageId,
          score: isHot ? Math.max(triage.score, 80) : triage.score,
          stage: isHot ? "hot" : triage.intent === "lead" ? "qualified" : "new",
          summary: triage.summary,
        });
      }

      if (isHot) {
        await db
          .update(schema.conversations)
          .set({ status: "pending_human" })
          .where(eq(schema.conversations.id, ctx.conversation.id));
      }
    });

    if (isHot) {
      await step.run("telegram-hot-lead", async () => {
        const db = getDb();
        const settings = await db.query.notificationSettings.findFirst({
          where: eq(schema.notificationSettings.brandId, ctx.brand.id),
        });
        if (settings?.telegramChatId) {
          await sendTelegramMessage(
            settings.telegramChatId,
            formatHotLeadAlert({
              brandName: ctx.brand.name,
              customer:
                ctx.conversation.customerHandle ||
                ctx.conversation.customerName ||
                "Unknown",
              message: ctx.message.body,
              summary: triage.summary,
            }),
          );
        }
        log.info("hot_lead_alerted", { messageId });
      });
      return { messageId, hot: true, autoReplied: false };
    }

    if (shouldAuto && triage.reply) {
      await step.run("auto-reply", async () => {
        const db = getDb();
        const account = await db.query.socialAccounts.findFirst({
          where: eq(schema.socialAccounts.brandId, ctx.brand.id),
        });
        if (account) {
          try {
            const token = decrypt(account.accessTokenEncrypted);
            const thread = ctx.conversation.externalThreadId;
            // Comments use comment id; DMs use recipient id — heuristic by prefix
            if (thread.startsWith("comment:")) {
              await replyToIgComment({
                commentId: thread.replace(/^comment:/, ""),
                message: triage.reply!,
                accessToken: token,
              });
            } else if (account.igUserId) {
              await sendIgDm({
                igUserId: account.igUserId,
                recipientId: thread.replace(/^dm:/, ""),
                message: triage.reply!,
                accessToken: token,
              });
            }
          } catch (e) {
            log.warn("auto_reply_meta_failed", {
              error: e instanceof Error ? e.message : String(e),
            });
          }
        }

        await db.insert(schema.messages).values({
          conversationId: ctx.conversation.id,
          direction: "out",
          body: triage.reply!,
          repliedBy: "agent",
          intent: triage.intent,
        });
      });
    }

    return { messageId, hot: false, autoReplied: shouldAuto };
  },
);
