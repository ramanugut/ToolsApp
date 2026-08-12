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

const brandSchema = z.object({
  name: z.string().min(1).max(200),
  voicePrompt: z.string().max(5000).optional().default(""),
  offer: z.string().max(5000).optional().default(""),
  cta: z.string().max(500).optional().default(""),
  colorsJson: z
    .object({
      primary: z.string().optional(),
      secondary: z.string().optional(),
      accent: z.string().optional(),
    })
    .optional(),
  logoUrl: z.string().url().optional().nullable().or(z.literal("")),
  timezone: z.string().max(64).optional().default("UTC"),
  onboardingComplete: z.boolean().optional(),
});

export async function GET() {
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  try {
    const brand = await getOwnerBrand(user.id);
    return json({ brand: brand ?? null });
  } catch (e) {
    return error(e instanceof Error ? e.message : "DB error", 500);
  }
}

export async function POST(req: Request) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { user, response } = await requireSessionUser();
  if (!user) return response!;

  const body = await req.json().catch(() => null);
  const parsed = brandSchema.safeParse(body);
  if (!parsed.success) return error(parsed.error.message);

  const db = getDb();
  const existing = await getOwnerBrand(user.id);
  const data = {
    name: parsed.data.name,
    voicePrompt: parsed.data.voicePrompt ?? "",
    offer: parsed.data.offer ?? "",
    cta: parsed.data.cta ?? "",
    colorsJson: parsed.data.colorsJson ?? {},
    logoUrl: parsed.data.logoUrl || null,
    timezone: parsed.data.timezone ?? "UTC",
    onboardingComplete:
      parsed.data.onboardingComplete ?? existing?.onboardingComplete ?? false,
    updatedAt: new Date(),
  };

  if (existing) {
    const [brand] = await db
      .update(schema.brands)
      .set(data)
      .where(eq(schema.brands.id, existing.id))
      .returning();
    return json({ brand });
  }

  const [brand] = await db
    .insert(schema.brands)
    .values({ ...data, userId: user.id })
    .returning();

  // Ensure notification settings row
  await db.insert(schema.notificationSettings).values({
    brandId: brand.id,
    reportEmail: user.email ?? undefined,
  });

  return json({ brand }, 201);
}
