import { and, eq, gte, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getOwnerBrand, json, requireSessionUser } from "@/lib/api";
import { startOfDay, addDays } from "date-fns";

export async function GET() {
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) {
    return json({
      postsToday: 0,
      scheduledAhead: 0,
      openInbox: 0,
      hotLeads: 0,
      recentPosts: [],
      upcoming: [],
    });
  }

  const db = getDb();
  const today = startOfDay(new Date());
  const tomorrow = addDays(today, 1);

  const postsToday = await db.query.posts.findMany({
    where: and(
      eq(schema.posts.brandId, brand.id),
      eq(schema.posts.status, "published"),
      gte(schema.posts.publishedAt, today),
      lte(schema.posts.publishedAt, tomorrow),
    ),
  });

  const upcoming = await db.query.posts.findMany({
    where: and(
      eq(schema.posts.brandId, brand.id),
      sql`${schema.posts.status} in ('scheduled','ready','generating')`,
    ),
    limit: 10,
  });

  const openInbox = await db.query.conversations.findMany({
    where: and(
      eq(schema.conversations.brandId, brand.id),
      sql`${schema.conversations.status} in ('open','pending_human')`,
    ),
  });

  const hotLeads = await db.query.leads.findMany({
    where: and(
      eq(schema.leads.brandId, brand.id),
      eq(schema.leads.stage, "hot"),
    ),
  });

  const recentPosts = await db.query.posts.findMany({
    where: eq(schema.posts.brandId, brand.id),
    limit: 5,
  });

  const schedules = await db.query.schedules.findMany({
    where: and(
      eq(schema.schedules.brandId, brand.id),
      eq(schema.schedules.isActive, true),
    ),
    limit: 5,
  });

  return json({
    postsToday: postsToday.length,
    scheduledAhead: upcoming.length,
    openInbox: openInbox.length,
    hotLeads: hotLeads.length,
    recentPosts,
    upcoming,
    schedules,
    igPublishQuotaHint: "≤100 publishes / rolling 24h (Instagram)",
  });
}
