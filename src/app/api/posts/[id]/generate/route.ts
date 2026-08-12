import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";
import { inngest } from "@/inngest/client";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  return withOwner(
    req,
    async ({ user, brand }) => {
      const rl = rateLimit(`generate:${user.id}`, 10, 60_000);
      if (!rl.ok) {
        return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
      }

      const db = getDb();
      const [post] = await db
        .select()
        .from(schema.posts)
        .where(and(eq(schema.posts.id, id), eq(schema.posts.brandId, brand!.id)))
        .limit(1);
      if (!post) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      await db
        .update(schema.posts)
        .set({ status: "generating", updatedAt: new Date(), errorMessage: null })
        .where(eq(schema.posts.id, id));

      // Event payload: IDs only (no tokens)
      await inngest.send({ name: "post/generate", data: { postId: id } });
      return NextResponse.json({ ok: true, postId: id, status: "generating" });
    },
    { requireBrand: true },
  );
}
