import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  assertCsrf,
  error,
  getOwnerBrand,
  json,
  requireSessionUser,
} from "@/lib/api";

const createSchema = z.object({
  brief: z.string().min(1).max(5000),
  platforms: z.array(z.enum(["instagram", "facebook"])).optional(),
  scheduledAt: z.string().datetime().optional().nullable(),
});

export async function GET() {
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return json({ posts: [] });
  const db = getDb();
  const posts = await db.query.posts.findMany({
    where: eq(schema.posts.brandId, brand.id),
    orderBy: [desc(schema.posts.createdAt)],
    limit: 100,
  });
  return json({ posts });
}

export async function POST(req: Request) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Create a brand kit first", 400);

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return error(parsed.error.message);

  const db = getDb();
  const scheduledAt = parsed.data.scheduledAt
    ? new Date(parsed.data.scheduledAt)
    : null;
  const [post] = await db
    .insert(schema.posts)
    .values({
      brandId: brand.id,
      brief: parsed.data.brief,
      platforms: parsed.data.platforms ?? ["instagram"],
      status: scheduledAt ? "scheduled" : "draft",
      scheduledAt,
    })
    .returning();

  return json({ post }, 201);
}
