import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";

export async function GET(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand }) => {
      const db = getDb();
      const conversations = await db
        .select()
        .from(schema.conversations)
        .where(eq(schema.conversations.brandId, brand!.id))
        .orderBy(desc(schema.conversations.lastMessageAt))
        .limit(50);

      const withMessages = await Promise.all(
        conversations.map(async (c) => {
          const messages = await db
            .select()
            .from(schema.messages)
            .where(eq(schema.messages.conversationId, c.id))
            .orderBy(desc(schema.messages.createdAt))
            .limit(20);
          return {
            ...c,
            messages: messages.reverse(),
            hasHotLead: messages.some((m) => m.isHotLead),
          };
        }),
      );

      return NextResponse.json({ conversations: withMessages });
    },
    { requireBrand: true },
  );
}
