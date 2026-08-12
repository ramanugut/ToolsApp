import { and, eq, gte } from "drizzle-orm";
import { inngest } from "@/inngest/client";
import { getDb, schema } from "@/db";
import { draftReportSummary } from "@/lib/groq";
import { sendReportEmail } from "@/lib/resend";
import { log } from "@/lib/logger";

export const reportSend = inngest.createFunction(
  {
    id: "report-send",
    retries: 2,
    triggers: [{ event: "report/send" }],
  },
  async ({ event, step }) => {
    const brandId = event.data.brandId;

    const targets = await step.run("load-settings", async () => {
      const db = getDb();
      if (brandId) {
        const s = await db.query.notificationSettings.findFirst({
          where: eq(schema.notificationSettings.brandId, brandId),
        });
        return s ? [s] : [];
      }
      return db.query.notificationSettings.findMany();
    });

    for (const settings of targets) {
      if (!settings.reportEmail) continue;

      await step.run(`send-${settings.brandId}`, async () => {
        const db = getDb();
        const brand = await db.query.brands.findFirst({
          where: eq(schema.brands.id, settings.brandId),
        });
        if (!brand) return;

        const since = settings.lastReportAt
          ? new Date(settings.lastReportAt as unknown as string)
          : new Date(0);
        const newLeads = await db.query.leads.findMany({
          where: and(
            eq(schema.leads.brandId, settings.brandId),
            gte(schema.leads.createdAt, since),
          ),
        });
        const hotLeads = newLeads.filter((l) => l.stage === "hot");
        const published = await db.query.posts.findMany({
          where: and(
            eq(schema.posts.brandId, settings.brandId),
            eq(schema.posts.status, "published"),
            gte(schema.posts.publishedAt, since),
          ),
        });
        const failures = await db.query.posts.findMany({
          where: and(
            eq(schema.posts.brandId, settings.brandId),
            eq(schema.posts.status, "failed"),
            gte(schema.posts.updatedAt, since),
          ),
        });

        let subject = `${brand.name} lead digest`;
        let html = `<h1>${brand.name}</h1>
<p>New leads: ${newLeads.length}</p>
<p>Hot leads: ${hotLeads.length}</p>
<p>Posts published: ${published.length}</p>
<p>Publish failures: ${failures.length}</p>`;
        let text = `${brand.name}\nNew leads: ${newLeads.length}\nHot: ${hotLeads.length}\nPublished: ${published.length}\nFailures: ${failures.length}`;

        try {
          const drafted = await draftReportSummary({
            brandName: brand.name,
            newLeads: newLeads.length,
            hotLeads: hotLeads.length,
            published: published.length,
            failures: failures.length,
            leadSnippets: newLeads
              .slice(0, 10)
              .map((l) => l.summary || "")
              .filter(Boolean),
          });
          subject = drafted.subject || subject;
          html = drafted.html || html;
          text = drafted.text || text;
        } catch {
          /* use fallback template */
        }

        const ok = await sendReportEmail({
          to: settings.reportEmail!,
          subject,
          html,
          text,
        });

        if (ok) {
          await db
            .update(schema.notificationSettings)
            .set({ lastReportAt: new Date(), updatedAt: new Date() })
            .where(eq(schema.notificationSettings.id, settings.id));
        }
        log.info("report_sent", {
          brandId: settings.brandId,
          ok,
          newLeads: newLeads.length,
        });
      });
    }

    return { brands: targets.length };
  },
);
