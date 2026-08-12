import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";
import { inngest } from "@/inngest/client";

const bodySchema = z.object({
  scheduledAt: z.string().datetime(),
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
        return NextResponse.json({ error: "Invalid scheduledAt" }, { status: 400 });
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

      const scheduledAt = new Date(parsed.data.scheduledAt);
      const needsGenerate = !post.caption || !post.imageBase64;

      const [updated] = await db
        .update(schema.posts)
        .set({
          scheduledAt,
          status: needsGenerate ? "generating" : "ready",
          updatedAt: new Date(),
        })
        .where(eq(schema.posts.id, id))
        .returning();

      if (needsGenerate) {
        await inngest.send({ name: "post/generate", data: { postId: id } });
      } else if (scheduledAt.getTime() <= Date.now()) {
        await inngest.send({ name: "post/publish", data: { postId: id } });
      }

      return NextResponse.json({ post: updated });
    },
    { requireBrand: true },
  );
}
