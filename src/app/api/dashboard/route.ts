import { and, count, desc, eq, gte, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";
import { remainingPublishQuota } from "@/lib/meta";

export async function GET(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand }) => {
      const db = getDb();
      const start = new Date();
      start.setUTCHours(0, 0, 0, 0);
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const [postsToday] = await db
        .select({ n: count() })
        .from(schema.posts)
        .where(
          and(
            eq(schema.posts.brandId, brand!.id),
            eq(schema.posts.status, "published"),
            gte(schema.posts.publishedAt, start),
          ),
        );

      const [scheduledAhead] = await db
        .select({ n: count() })
        .from(schema.posts)
        .where(
          and(
            eq(schema.posts.brandId, brand!.id),
            inArray(schema.posts.status, ["ready", "scheduled", "generating"]),
          ),
        );

      const [openInbox] = await db
        .select({ n: count() })
        .from(schema.conversations)
        .where(
          and(
            eq(schema.conversations.brandId, brand!.id),
            eq(schema.conversations.status, "open"),
          ),
        );

      const [hotLeads] = await db
        .select({ n: count() })
        .from(schema.leads)
        .where(
          and(eq(schema.leads.brandId, brand!.id), eq(schema.leads.stage, "hot")),
        );

      const [published24h] = await db
        .select({ n: count() })
        .from(schema.posts)
        .where(
          and(
            eq(schema.posts.brandId, brand!.id),
            eq(schema.posts.status, "published"),
            gte(schema.posts.publishedAt, since24h),
          ),
        );

      const upcoming = await db
        .select({
          id: schema.posts.id,
          brief: schema.posts.brief,
          caption: schema.posts.caption,
          status: schema.posts.status,
          scheduledAt: schema.posts.scheduledAt,
        })
        .from(schema.posts)
        .where(
          and(
            eq(schema.posts.brandId, brand!.id),
            inArray(schema.posts.status, ["ready", "scheduled", "generating"]),
          ),
        )
        .orderBy(desc(schema.posts.scheduledAt))
        .limit(8);

      const [account] = await db
        .select({
          igUserId: schema.socialAccounts.igUserId,
          status: schema.socialAccounts.status,
        })
        .from(schema.socialAccounts)
        .where(eq(schema.socialAccounts.brandId, brand!.id))
        .limit(1);

      return NextResponse.json({
        kpis: {
          postsToday: Number(postsToday?.n ?? 0),
          scheduledAhead: Number(scheduledAhead?.n ?? 0),
          openInbox: Number(openInbox?.n ?? 0),
          hotLeads: Number(hotLeads?.n ?? 0),
          igPublishRemaining: remainingPublishQuota(
            Number(published24h?.n ?? 0),
          ),
        },
        upcoming,
        instagramConnected: Boolean(account?.igUserId),
      });
    },
    { requireBrand: true },
  );
}
