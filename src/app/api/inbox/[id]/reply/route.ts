import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";
import { decryptToken, replyToComment, sendIgMessage } from "@/lib/meta";

const bodySchema = z.object({
  body: z.string().min(1).max(2000),
});

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  return withOwner(
    req,
    async ({ brand, req: r }) => {
      const parsed = bodySchema.safeParse(await r.json());
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid input" }, { status: 400 });
      }

      const db = getDb();
      const [conversation] = await db
        .select()
        .from(schema.conversations)
        .where(
          and(
            eq(schema.conversations.id, id),
            eq(schema.conversations.brandId, brand!.id),
          ),
        )
        .limit(1);
      if (!conversation) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      const [account] = await db
        .select()
        .from(schema.socialAccounts)
        .where(eq(schema.socialAccounts.brandId, brand!.id))
        .limit(1);

      let externalId: string | undefined;
      if (account?.accessTokenEncrypted) {
        const token = decryptToken(account.accessTokenEncrypted);
        const thread = conversation.externalThreadId;
        if (thread.startsWith("comment:")) {
          externalId = await replyToComment({
            commentId: thread.replace(/^comment:/, ""),
            message: parsed.data.body,
            accessToken: token,
          });
        } else if (account.igUserId) {
          externalId = await sendIgMessage({
            igUserId: account.igUserId,
            recipientId: thread.replace(/^dm:/, ""),
            message: parsed.data.body,
            accessToken: token,
          });
        }
      }

      const [message] = await db
        .insert(schema.messages)
        .values({
          conversationId: conversation.id,
          direction: "out",
          body: parsed.data.body,
          externalMessageId: externalId,
          repliedBy: "human",
        })
        .returning();

      await db
        .update(schema.conversations)
        .set({ status: "open", lastMessageAt: new Date() })
        .where(eq(schema.conversations.id, conversation.id));

      return NextResponse.json({ message });
    },
    { requireBrand: true },
  );
}
