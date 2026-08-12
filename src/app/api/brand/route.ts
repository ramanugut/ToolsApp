import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";

const brandSchema = z.object({
  name: z.string().min(1).max(200),
  voicePrompt: z.string().max(4000).optional().default(""),
  offer: z.string().max(2000).optional().default(""),
  cta: z.string().max(500).optional().default(""),
  colorsJson: z.array(z.string()).optional().default([]),
  logoUrl: z.string().url().optional().nullable(),
  timezone: z.string().max(64).optional().default("UTC"),
  onboardingComplete: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  return withOwner(req, async ({ brand }) => {
    return NextResponse.json({ brand });
  });
}

export async function POST(req: NextRequest) {
  return withOwner(req, async ({ user, brand, req: r }) => {
    const parsed = brandSchema.safeParse(await r.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const db = getDb();
    const data = parsed.data;

    if (brand) {
      const [updated] = await db
        .update(schema.brands)
        .set({
          name: data.name,
          voicePrompt: data.voicePrompt,
          offer: data.offer,
          cta: data.cta,
          colorsJson: data.colorsJson,
          logoUrl: data.logoUrl ?? null,
          timezone: data.timezone,
          onboardingComplete:
            data.onboardingComplete ?? brand.onboardingComplete,
          updatedAt: new Date(),
        })
        .where(eq(schema.brands.id, brand.id))
        .returning();
      return NextResponse.json({ brand: updated });
    }

    const [created] = await db
      .insert(schema.brands)
      .values({
        userId: user.id,
        name: data.name,
        voicePrompt: data.voicePrompt,
        offer: data.offer,
        cta: data.cta,
        colorsJson: data.colorsJson,
        logoUrl: data.logoUrl ?? null,
        timezone: data.timezone,
        onboardingComplete: data.onboardingComplete ?? false,
      })
      .returning();

    // Ensure notification settings row exists
    await db.insert(schema.notificationSettings).values({
      brandId: created.id,
      reportEmail: user.email,
    });

    return NextResponse.json({ brand: created }, { status: 201 });
  });
}
