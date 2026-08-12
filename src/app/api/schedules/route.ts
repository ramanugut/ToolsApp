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
import { computeNextRunAt, nextFromCron } from "@/lib/schedule-utils";
import { addHours } from "date-fns";

const createSchema = z.object({
  name: z.string().min(1).max(200),
  briefTemplate: z.string().min(1).max(5000),
  platforms: z.array(z.enum(["instagram", "facebook"])).optional(),
  runAt: z.string().datetime().optional().nullable(),
  cron: z.string().max(64).optional().nullable(),
  intervalHours: z.number().int().positive().max(24 * 30).optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return json({ schedules: [] });
  const db = getDb();
  const schedules = await db.query.schedules.findMany({
    where: eq(schema.schedules.brandId, brand.id),
    orderBy: [desc(schema.schedules.createdAt)],
  });
  return json({ schedules });
}

export async function POST(req: Request) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Brand required", 400);

  const body = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return error(parsed.error.message);

  const runAt = parsed.data.runAt ? new Date(parsed.data.runAt) : null;
  let nextRunAt: Date | null = runAt;
  if (!nextRunAt && parsed.data.intervalHours) {
    nextRunAt = addHours(new Date(), parsed.data.intervalHours);
  }
  if (!nextRunAt && parsed.data.cron) {
    nextRunAt = nextFromCron(parsed.data.cron, new Date());
  }
  if (!nextRunAt) {
    nextRunAt = addHours(new Date(), 24);
  }

  const db = getDb();
  const [schedule] = await db
    .insert(schema.schedules)
    .values({
      brandId: brand.id,
      name: parsed.data.name,
      briefTemplate: parsed.data.briefTemplate,
      platforms: parsed.data.platforms ?? ["instagram"],
      runAt,
      cron: parsed.data.cron ?? null,
      intervalHours: parsed.data.intervalHours ?? null,
      nextRunAt,
      isActive: parsed.data.isActive ?? true,
    })
    .returning();

  // Preview next 3 runs for UI
  const upcoming: string[] = [];
  let cursor: {
    runAt: Date | null;
    cron: string | null;
    intervalHours: number | null;
    nextRunAt: Date | null;
    lastRunAt: Date | null;
  } = {
    runAt,
    cron: parsed.data.cron ?? null,
    intervalHours: parsed.data.intervalHours ?? null,
    nextRunAt,
    lastRunAt: null,
  };
  for (let i = 0; i < 3; i++) {
    if (!cursor.nextRunAt) break;
    upcoming.push(cursor.nextRunAt.toISOString());
    const n = computeNextRunAt(cursor);
    cursor = { ...cursor, nextRunAt: n, lastRunAt: cursor.nextRunAt };
  }

  return json({ schedule, upcoming }, 201);
}
