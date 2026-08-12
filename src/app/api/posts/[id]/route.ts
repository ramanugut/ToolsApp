import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";

const patchSchema = z.object({
  brief: z.string().max(4000).optional(),
  caption: z.string().max(2200).optional(),
  imagePrompt: z.string().max(2000).optional(),
});

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  return withOwner(
    req,
    async ({ brand }) => {
      const db = getDb();
      const [post] = await db
        .select({
          id: schema.posts.id,
          brief: schema.posts.brief,
          caption: schema.posts.caption,
          imageUrl: schema.posts.imageUrl,
          imagePrompt: schema.posts.imagePrompt,
          platforms: schema.posts.platforms,
          status: schema.posts.status,
          scheduledAt: schema.posts.scheduledAt,
          publishedAt: schema.posts.publishedAt,
          externalIdsJson: schema.posts.externalIdsJson,
          errorMessage: schema.posts.errorMessage,
          createdAt: schema.posts.createdAt,
          updatedAt: schema.posts.updatedAt,
        })
        .from(schema.posts)
        .where(and(eq(schema.posts.id, id), eq(schema.posts.brandId, brand!.id)))
        .limit(1);
      if (!post) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      return NextResponse.json({ post });
    },
    { requireBrand: true },
  );
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  return withOwner(
    req,
    async ({ brand, req: r }) => {
      const parsed = patchSchema.safeParse(await r.json());
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid input" }, { status: 400 });
      }
      const db = getDb();
      const [updated] = await db
        .update(schema.posts)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(and(eq(schema.posts.id, id), eq(schema.posts.brandId, brand!.id)))
        .returning({
          id: schema.posts.id,
          brief: schema.posts.brief,
          caption: schema.posts.caption,
          imageUrl: schema.posts.imageUrl,
          status: schema.posts.status,
          scheduledAt: schema.posts.scheduledAt,
        });
      if (!updated) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      return NextResponse.json({ post: updated });
    },
    { requireBrand: true },
  );
}
