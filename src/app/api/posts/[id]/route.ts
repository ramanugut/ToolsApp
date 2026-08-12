import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  assertCsrf,
  error,
  getOwnerBrand,
  json,
  requireSessionUser,
} from "@/lib/api";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Not found", 404);
  const { id } = await params;
  const db = getDb();
  const post = await db.query.posts.findFirst({
    where: and(eq(schema.posts.id, id), eq(schema.posts.brandId, brand.id)),
  });
  if (!post) return error("Not found", 404);
  return json({ post });
}

const patchSchema = z.object({
  brief: z.string().max(5000).optional(),
  caption: z.string().max(5000).optional().nullable(),
  imageUrl: z.string().url().optional().nullable(),
  imagePrompt: z.string().max(5000).optional().nullable(),
  platforms: z.array(z.enum(["instagram", "facebook"])).optional(),
  status: z
    .enum([
      "draft",
      "scheduled",
      "generating",
      "ready",
      "publishing",
      "published",
      "failed",
    ])
    .optional(),
  scheduledAt: z.string().datetime().optional().nullable(),
});

export async function PATCH(req: Request, { params }: Params) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Not found", 404);
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return error(parsed.error.message);

  const db = getDb();
  const [post] = await db
    .update(schema.posts)
    .set({
      ...parsed.data,
      scheduledAt:
        parsed.data.scheduledAt === undefined
          ? undefined
          : parsed.data.scheduledAt
            ? new Date(parsed.data.scheduledAt)
            : null,
      updatedAt: new Date(),
    })
    .where(and(eq(schema.posts.id, id), eq(schema.posts.brandId, brand.id)))
    .returning();
  if (!post) return error("Not found", 404);
  return json({ post });
}
