import { and, eq, gte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { inngest } from "@/inngest/client";
import { draftReportSummary } from "@/lib/groq";
import { logJob } from "@/lib/logger";
import { reportHtml, sendReportEmail } from "@/lib/resend";

export const reportSend = inngest.createFunction(
  {
    id: "report-send",
    retries: 2,
    triggers: [{ event: "report/send" }],
  },
  async ({ event, step }) => {
    const brandId = event.data.brandId as string | undefined;

    const targets = await step.run("load-targets", async () => {
      const db = getDb();
      if (brandId) {
        return db
          .select()
          .from(schema.notificationSettings)
          .where(eq(schema.notificationSettings.brandId, brandId));
      }
      return db.select().from(schema.notificationSettings);
    });

    const results: Array<{ brandId: string; ok: boolean }> = [];

    for (const settings of targets) {
      if (!settings.reportEmail) continue;

      const ok = await step.run(`send-${settings.brandId}`, async () => {
        const db = getDb();
        const since = settings.lastReportAt
          ? new Date(settings.lastReportAt)
          : new Date(Date.now() - 24 * 60 * 60 * 1000);

        const [brand] = await db
          .select()
          .from(schema.brands)
          .where(eq(schema.brands.id, settings.brandId))
          .limit(1);

        const newLeads = await db
          .select()
          .from(schema.leads)
          .where(
            and(
              eq(schema.leads.brandId, settings.brandId),
              gte(schema.leads.createdAt, since),
            ),
          );

        const hotLeads = newLeads.filter((l) => l.stage === "hot");

        const published = await db
          .select()
          .from(schema.posts)
          .where(
            and(
              eq(schema.posts.brandId, settings.brandId),
              eq(schema.posts.status, "published"),
              gte(schema.posts.publishedAt, since),
            ),
          );

        const failed = await db
          .select()
          .from(schema.posts)
          .where(
            and(
              eq(schema.posts.brandId, settings.brandId),
              eq(schema.posts.status, "failed"),
              gte(schema.posts.updatedAt, since),
            ),
          );

        const stats = {
          newLeads: newLeads.length,
          hotLeads: hotLeads.length,
          published: published.length,
          failed: failed.length,
        };

        let narrative = "";
        try {
          narrative = await draftReportSummary(stats);
        } catch {
          narrative = `New leads: ${stats.newLeads}. Hot: ${stats.hotLeads}. Published: ${stats.published}. Failed: ${stats.failed}.`;
        }

        const brandName = brand?.name ?? "Your brand";
        const text = `BrandOps digest — ${brandName}\n\nNew leads: ${stats.newLeads}\nHot leads: ${stats.hotLeads}\nPublished: ${stats.published}\nFailed: ${stats.failed}\n\n${narrative}`;
        const html = reportHtml({ brandName, ...stats, narrative });

        const sent = await sendReportEmail({
          to: settings.reportEmail!,
          subject: `BrandOps digest — ${brandName}`,
          html,
          text,
        });

        if (sent.ok) {
          await db
            .update(schema.notificationSettings)
            .set({ lastReportAt: new Date(), updatedAt: new Date() })
            .where(eq(schema.notificationSettings.id, settings.id));
        }

        logJob("report.send", {
          brandId: settings.brandId,
          ok: sent.ok,
        });
        return sent.ok;
      });

      results.push({ brandId: settings.brandId, ok });
    }

    return { results };
  },
);
