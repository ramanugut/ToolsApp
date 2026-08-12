import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { error, getOwnerBrand, json, requireSessionUser } from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Not found", 404);
  const { id } = await params;
  const db = getDb();
  const conversation = await db.query.conversations.findFirst({
    where: and(
      eq(schema.conversations.id, id),
      eq(schema.conversations.brandId, brand.id),
    ),
  });
  if (!conversation) return error("Not found", 404);
  const messages = await db.query.messages.findMany({
    where: eq(schema.messages.conversationId, id),
    orderBy: [asc(schema.messages.createdAt)],
  });
  return json({ conversation, messages });
}
