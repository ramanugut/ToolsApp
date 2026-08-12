import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  assertCsrf,
  error,
  getOwnerBrand,
  json,
  requireSessionUser,
} from "@/lib/api";

const schemaBody = z.object({
  telegramChatId: z.string().max(64).optional().nullable(),
  reportEmail: z.string().email().optional().nullable().or(z.literal("")),
  reportCadence: z.enum(["daily", "every_2_days", "weekly"]).optional(),
  notifyOnPublishFail: z.boolean().optional(),
});

export async function GET() {
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return json({ settings: null });
  const db = getDb();
  let settings = await db.query.notificationSettings.findFirst({
    where: eq(schema.notificationSettings.brandId, brand.id),
  });
  if (!settings) {
    const [created] = await db
      .insert(schema.notificationSettings)
      .values({ brandId: brand.id, reportEmail: user.email ?? undefined })
      .returning();
    settings = created;
  }

  // Also return social account status (no tokens)
  const social = await db.query.socialAccounts.findMany({
    where: eq(schema.socialAccounts.brandId, brand.id),
  });

  return json({
    settings,
    social: social.map((s) => ({
      id: s.id,
      platform: s.platform,
      status: s.status,
      pageId: s.pageId,
      igUserId: s.igUserId,
      tokenExpiresAt: s.tokenExpiresAt,
    })),
  });
}

export async function POST(req: Request) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Brand required", 400);

  const parsed = schemaBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error(parsed.error.message);

  const db = getDb();
  const existing = await db.query.notificationSettings.findFirst({
    where: eq(schema.notificationSettings.brandId, brand.id),
  });

  const values = {
    telegramChatId: parsed.data.telegramChatId ?? undefined,
    reportEmail:
      parsed.data.reportEmail === ""
        ? null
        : (parsed.data.reportEmail ?? undefined),
    reportCadence: parsed.data.reportCadence,
    notifyOnPublishFail: parsed.data.notifyOnPublishFail,
    updatedAt: new Date(),
  };

  if (existing) {
    const [settings] = await db
      .update(schema.notificationSettings)
      .set(values)
      .where(eq(schema.notificationSettings.id, existing.id))
      .returning();
    return json({ settings });
  }

  const [settings] = await db
    .insert(schema.notificationSettings)
    .values({ brandId: brand.id, ...values })
    .returning();
  return json({ settings }, 201);
}
