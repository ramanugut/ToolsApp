import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getOwnerBrand, json, requireSessionUser } from "@/lib/api";

export async function GET() {
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return json({ conversations: [] });
  const db = getDb();
  const conversations = await db.query.conversations.findMany({
    where: eq(schema.conversations.brandId, brand.id),
    orderBy: [desc(schema.conversations.lastMessageAt)],
    limit: 100,
  });

  const withPreview = await Promise.all(
    conversations.map(async (c) => {
      const msgs = await db.query.messages.findMany({
        where: eq(schema.messages.conversationId, c.id),
        orderBy: [desc(schema.messages.createdAt)],
        limit: 1,
      });
      const hot = await db.query.messages.findFirst({
        where: eq(schema.messages.conversationId, c.id),
      });
      const anyHot = (
        await db.query.messages.findMany({
          where: eq(schema.messages.conversationId, c.id),
          limit: 50,
        })
      ).some((m) => m.isHotLead);
      return {
        ...c,
        lastMessage: msgs[0] ?? null,
        isHot: anyHot || c.status === "pending_human",
        lastIntent: hot?.intent ?? msgs[0]?.intent ?? null,
      };
    }),
  );

  return json({ conversations: withPreview });
}
