import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  assertCsrf,
  error,
  getOwnerBrand,
  json,
  requireSessionUser,
} from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { inngest } from "@/inngest/client";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { user, response } = await requireSessionUser();
  if (!user) return response!;

  const rl = rateLimit(`publish:${user.id}`, 30, 24 * 60 * 60 * 1000);
  if (!rl.ok) return error("Publish rate limit exceeded (IG ≤100/day)", 429);

  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Brand required", 400);
  const { id } = await params;
  const db = getDb();
  const post = await db.query.posts.findFirst({
    where: and(eq(schema.posts.id, id), eq(schema.posts.brandId, brand.id)),
  });
  if (!post) return error("Not found", 404);
  if (!post.caption || !post.imageUrl) {
    return error("Generate caption + image before publishing", 400);
  }

  // If still draft/scheduled without generate complete, generate first
  if (post.status === "draft" || post.status === "failed") {
    await db
      .update(schema.posts)
      .set({
        status: post.imageUrl ? "ready" : "generating",
        scheduledAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.posts.id, id));
  }

  await inngest.send({ name: "post/publish", data: { postId: id } });
  return json({ ok: true, postId: id, remainingQuotaHint: rl.remaining });
}
