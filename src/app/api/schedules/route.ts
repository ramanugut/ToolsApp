import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";
import { computeNextRunAt } from "@/lib/schedule";

const createSchema = z
  .object({
    name: z.string().min(1).max(200),
    briefTemplate: z.string().min(1).max(4000),
    platforms: z.array(z.enum(["instagram", "facebook"])).optional(),
    runAt: z.string().datetime().optional().nullable(),
    cronExpr: z.string().max(64).optional().nullable(),
    intervalHours: z.number().int().positive().max(24 * 30).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.runAt || v.cronExpr || v.intervalHours), {
    message: "Provide runAt, cronExpr, or intervalHours",
  });

export async function GET(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand }) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(schema.schedules)
        .where(eq(schema.schedules.brandId, brand!.id))
        .orderBy(desc(schema.schedules.createdAt));
      return NextResponse.json({ schedules: rows });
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
        return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
      }

      const now = new Date();
      const runAt = parsed.data.runAt ? new Date(parsed.data.runAt) : null;
      let nextRunAt: Date | null = runAt;
      if (!nextRunAt) {
        nextRunAt = computeNextRunAt({
          from: new Date(now.getTime() - 1000),
          cronExpr: parsed.data.cronExpr,
          intervalHours: parsed.data.intervalHours,
          runAt,
        });
      }

      const db = getDb();
      const [schedule] = await db
        .insert(schema.schedules)
        .values({
          brandId: brand!.id,
          name: parsed.data.name,
          briefTemplate: parsed.data.briefTemplate,
          platforms: parsed.data.platforms ?? ["instagram"],
          runAt,
          cronExpr: parsed.data.cronExpr ?? null,
          intervalHours: parsed.data.intervalHours ?? null,
          nextRunAt,
          isActive: parsed.data.isActive ?? true,
        })
        .returning();

      return NextResponse.json({ schedule }, { status: 201 });
    },
    { requireBrand: true },
  );
}

export async function PATCH(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand, req: r }) => {
      const body = await r.json();
      const id = body?.id as string | undefined;
      if (!id) {
        return NextResponse.json({ error: "id required" }, { status: 400 });
      }
      const db = getDb();
      const [existing] = await db
        .select()
        .from(schema.schedules)
        .where(eq(schema.schedules.id, id))
        .limit(1);
      if (!existing || existing.brandId !== brand!.id) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      const [updated] = await db
        .update(schema.schedules)
        .set({
          isActive:
            typeof body.isActive === "boolean"
              ? body.isActive
              : existing.isActive,
          name: typeof body.name === "string" ? body.name : existing.name,
          briefTemplate:
            typeof body.briefTemplate === "string"
              ? body.briefTemplate
              : existing.briefTemplate,
        })
        .where(eq(schema.schedules.id, id))
        .returning();

      return NextResponse.json({ schedule: updated });
    },
    { requireBrand: true },
  );
}
