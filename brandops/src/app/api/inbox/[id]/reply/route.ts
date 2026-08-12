import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  assertCsrf,
  error,
  getOwnerBrand,
  json,
  requireSessionUser,
} from "@/lib/api";
import { decrypt } from "@/lib/encryption";
import { replyToIgComment, sendIgDm } from "@/lib/meta";

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  body: z.string().min(1).max(4000),
});

export async function POST(req: Request, { params }: Params) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Not found", 404);
  const { id } = await params;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error(parsed.error.message);

  const db = getDb();
  const conversation = await db.query.conversations.findFirst({
    where: and(
      eq(schema.conversations.id, id),
      eq(schema.conversations.brandId, brand.id),
    ),
  });
  if (!conversation) return error("Not found", 404);

  const account = await db.query.socialAccounts.findFirst({
    where: eq(schema.socialAccounts.brandId, brand.id),
  });

  if (account) {
    try {
      const token = decrypt(account.accessTokenEncrypted);
      const thread = conversation.externalThreadId;
      if (thread.startsWith("comment:")) {
        await replyToIgComment({
          commentId: thread.replace(/^comment:/, ""),
          message: parsed.data.body,
          accessToken: token,
        });
      } else if (account.igUserId) {
        await sendIgDm({
          igUserId: account.igUserId,
          recipientId: thread.replace(/^dm:/, ""),
          message: parsed.data.body,
          accessToken: token,
        });
      }
    } catch (e) {
      return error(
        e instanceof Error ? e.message : "Meta reply failed",
        502,
      );
    }
  }

  const [message] = await db
    .insert(schema.messages)
    .values({
      conversationId: id,
      direction: "out",
      body: parsed.data.body,
      repliedBy: "human",
    })
    .returning();

  await db
    .update(schema.conversations)
    .set({ status: "open", lastMessageAt: new Date() })
    .where(eq(schema.conversations.id, id));

  return json({ message });
}
