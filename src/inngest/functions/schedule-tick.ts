import { and, eq, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { inngest } from "@/inngest/client";
import { logJob } from "@/lib/logger";
import { cadenceDue, computeNextRunAt } from "@/lib/schedule";

export const scheduleTick = inngest.createFunction(
  {
    id: "schedule-tick",
    retries: 2,
    triggers: [{ cron: "*/5 * * * *" }, { event: "schedule/tick" }],
  },
  async ({ step }) => {
    const due = await step.run("load-due-schedules", async () => {
      const db = getDb();
      const now = new Date();
      return db
        .select()
        .from(schema.schedules)
        .where(
          and(
            eq(schema.schedules.isActive, true),
            lte(schema.schedules.nextRunAt, now),
          ),
        );
    });

    const createdPostIds: string[] = [];

    for (const schedule of due) {
      const postId = await step.run(`create-post-${schedule.id}`, async () => {
        const db = getDb();
        const now = new Date();
        const [post] = await db
          .insert(schema.posts)
          .values({
            brandId: schedule.brandId,
            scheduleId: schedule.id,
            brief: schedule.briefTemplate,
            platforms: schedule.platforms ?? ["instagram"],
            status: "generating",
            scheduledAt: now,
            idempotencyKey: `sched:${schedule.id}:${
              schedule.nextRunAt
                ? new Date(schedule.nextRunAt).toISOString()
                : now.toISOString()
            }`,
          })
          .returning();

        const next = computeNextRunAt({
          from: now,
          cronExpr: schedule.cronExpr,
          intervalHours: schedule.intervalHours,
          runAt: schedule.runAt ? new Date(schedule.runAt) : null,
        });

        await db
          .update(schema.schedules)
          .set({
            lastRunAt: now,
            nextRunAt: next,
            isActive: next ? schedule.isActive : false,
          })
          .where(eq(schema.schedules.id, schedule.id));

        logJob("schedule.tick", {
          scheduleId: schedule.id,
          postId: post.id,
        });
        return post.id;
      });

      createdPostIds.push(postId);
      await step.sendEvent(`generate-${postId}`, {
        name: "post/generate",
        data: { postId },
      });
    }

    const readyDue = await step.run("load-due-ready-posts", async () => {
      const db = getDb();
      return db
        .select({ id: schema.posts.id })
        .from(schema.posts)
        .where(
          and(
            eq(schema.posts.status, "ready"),
            lte(schema.posts.scheduledAt, new Date()),
          ),
        );
    });

    for (const p of readyDue) {
      await step.sendEvent(`publish-ready-${p.id}`, {
        name: "post/publish",
        data: { postId: p.id },
      });
    }

    await step.run("check-reports", async () => {
      const db = getDb();
      const settings = await db.select().from(schema.notificationSettings);
      for (const s of settings) {
        if (s.reportEmail && cadenceDue(s.reportCadence, s.lastReportAt)) {
          await inngest.send({
            name: "report/send",
            data: { brandId: s.brandId },
          });
        }
      }
    });

    return {
      schedulesProcessed: due.length,
      postsCreated: createdPostIds.length,
      readyQueued: readyDue.length,
    };
  },
);
