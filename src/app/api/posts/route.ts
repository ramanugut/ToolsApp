import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";

const createSchema = z.object({
  brief: z.string().min(1).max(4000),
  platforms: z.array(z.enum(["instagram", "facebook"])).optional(),
  scheduledAt: z.string().datetime().optional().nullable(),
});

export async function GET(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand }) => {
      const db = getDb();
      const rows = await db
        .select({
          id: schema.posts.id,
          brief: schema.posts.brief,
          caption: schema.posts.caption,
          imageUrl: schema.posts.imageUrl,
          platforms: schema.posts.platforms,
          status: schema.posts.status,
          scheduledAt: schema.posts.scheduledAt,
          publishedAt: schema.posts.publishedAt,
          errorMessage: schema.posts.errorMessage,
          createdAt: schema.posts.createdAt,
          updatedAt: schema.posts.updatedAt,
        })
        .from(schema.posts)
        .where(eq(schema.posts.brandId, brand!.id))
        .orderBy(desc(schema.posts.createdAt))
        .limit(100);
      return NextResponse.json({ posts: rows });
    },
    { requireBrand: true },
  );
}

export async function POST(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand, req: r }) => {
      const parsed = createSchema.safeParse(await r.json());
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid input" }, { status: 400 });
      }
      const db = getDb();
      const [post] = await db
        .insert(schema.posts)
        .values({
          brandId: brand!.id,
          brief: parsed.data.brief,
          platforms: parsed.data.platforms ?? ["instagram"],
          status: "draft",
          scheduledAt: parsed.data.scheduledAt
            ? new Date(parsed.data.scheduledAt)
            : null,
        })
        .returning();
      return NextResponse.json({ post }, { status: 201 });
    },
    { requireBrand: true },
  );
}
