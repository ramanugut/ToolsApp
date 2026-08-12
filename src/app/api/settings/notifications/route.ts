import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";

const schemaBody = z.object({
  telegramChatId: z.string().max(64).optional().nullable(),
  reportEmail: z.string().email().optional().nullable(),
  reportCadence: z.enum(["daily", "every_2_days", "weekly"]).optional(),
  notifyOnPublishFail: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand }) => {
      const db = getDb();
      const [settings] = await db
        .select()
        .from(schema.notificationSettings)
        .where(eq(schema.notificationSettings.brandId, brand!.id))
        .limit(1);
      return NextResponse.json({ settings: settings ?? null });
    },
    { requireBrand: true },
  );
}

export async function POST(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand, req: r }) => {
      const parsed = schemaBody.safeParse(await r.json());
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid input" }, { status: 400 });
      }

      const db = getDb();
      const [existing] = await db
        .select()
        .from(schema.notificationSettings)
        .where(eq(schema.notificationSettings.brandId, brand!.id))
        .limit(1);

      if (existing) {
        const [settings] = await db
          .update(schema.notificationSettings)
          .set({
            telegramChatId:
              parsed.data.telegramChatId !== undefined
                ? parsed.data.telegramChatId
                : existing.telegramChatId,
            reportEmail:
              parsed.data.reportEmail !== undefined
                ? parsed.data.reportEmail
                : existing.reportEmail,
            reportCadence: parsed.data.reportCadence ?? existing.reportCadence,
            notifyOnPublishFail:
              parsed.data.notifyOnPublishFail ?? existing.notifyOnPublishFail,
            updatedAt: new Date(),
          })
          .where(eq(schema.notificationSettings.id, existing.id))
          .returning();
        return NextResponse.json({ settings });
      }

      const [settings] = await db
        .insert(schema.notificationSettings)
        .values({
          brandId: brand!.id,
          telegramChatId: parsed.data.telegramChatId,
          reportEmail: parsed.data.reportEmail,
          reportCadence: parsed.data.reportCadence ?? "daily",
          notifyOnPublishFail: parsed.data.notifyOnPublishFail ?? true,
        })
        .returning();
      return NextResponse.json({ settings }, { status: 201 });
    },
    { requireBrand: true },
  );
}
