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

const patchSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  briefTemplate: z.string().min(1).max(5000).optional(),
  isActive: z.boolean().optional(),
  cron: z.string().max(64).optional().nullable(),
  intervalHours: z.number().int().positive().optional().nullable(),
  nextRunAt: z.string().datetime().optional().nullable(),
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
  const [schedule] = await db
    .update(schema.schedules)
    .set({
      ...parsed.data,
      nextRunAt:
        parsed.data.nextRunAt === undefined
          ? undefined
          : parsed.data.nextRunAt
            ? new Date(parsed.data.nextRunAt)
            : null,
    })
    .where(
      and(eq(schema.schedules.id, id), eq(schema.schedules.brandId, brand.id)),
    )
    .returning();
  if (!schedule) return error("Not found", 404);
  return json({ schedule });
}

export async function DELETE(req: Request, { params }: Params) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Not found", 404);
  const { id } = await params;
  const db = getDb();
  await db
    .delete(schema.schedules)
    .where(
      and(eq(schema.schedules.id, id), eq(schema.schedules.brandId, brand.id)),
    );
  return json({ ok: true });
}
