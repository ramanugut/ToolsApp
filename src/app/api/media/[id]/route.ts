import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";

/** Public image bytes for Instagram Graph image_url. */
export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const db = getDb();
  const [post] = await db
    .select({
      imageBase64: schema.posts.imageBase64,
      imageContentType: schema.posts.imageContentType,
    })
    .from(schema.posts)
    .where(eq(schema.posts.id, id))
    .limit(1);

  if (!post?.imageBase64) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const buf = Buffer.from(post.imageBase64, "base64");
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": post.imageContentType || "image/jpeg",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
