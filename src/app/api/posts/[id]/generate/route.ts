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

  const rl = rateLimit(`generate:${user.id}`, 20, 60 * 60 * 1000);
  if (!rl.ok) return error("Generate rate limit exceeded", 429);

  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Brand required", 400);
  const { id } = await params;
  const db = getDb();
  const post = await db.query.posts.findFirst({
    where: and(eq(schema.posts.id, id), eq(schema.posts.brandId, brand.id)),
  });
  if (!post) return error("Not found", 404);

  await db
    .update(schema.posts)
    .set({ status: "generating", errorMessage: null, updatedAt: new Date() })
    .where(eq(schema.posts.id, id));

  await inngest.send({ name: "post/generate", data: { postId: id } });
  return json({ ok: true, postId: id });
}
