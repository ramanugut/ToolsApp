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

const schemaBody = z.object({
  scheduledAt: z.string().datetime(),
});

export async function POST(req: Request, { params }: Params) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Brand required", 400);
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = schemaBody.safeParse(body);
  if (!parsed.success) return error(parsed.error.message);

  const db = getDb();
  const when = new Date(parsed.data.scheduledAt);
  const status =
    /* keep generating/ready if assets exist later; mark scheduled for now */ "scheduled" as const;

  const [post] = await db
    .update(schema.posts)
    .set({
      scheduledAt: when,
      status,
      updatedAt: new Date(),
    })
    .where(and(eq(schema.posts.id, id), eq(schema.posts.brandId, brand.id)))
    .returning();
  if (!post) return error("Not found", 404);
  return json({ post });
}
