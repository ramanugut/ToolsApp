import { and, eq, lte } from "drizzle-orm";
import { inngest } from "@/inngest/client";
import { getDb, schema } from "@/db";
import { computeNextRunAt, cadenceDue } from "@/lib/schedule-utils";
import { log } from "@/lib/logger";

export const scheduleTick = inngest.createFunction(
  {
    id: "schedule-tick",
    retries: 2,
    triggers: [{ event: "schedule/tick" }],
  },
  async ({ step }) => {
    const result = await step.run("process-due-schedules", async () => {
      const db = getDb();
      const now = new Date();
      const due = await db.query.schedules.findMany({
        where: and(
          eq(schema.schedules.isActive, true),
          lte(schema.schedules.nextRunAt, now),
        ),
        limit: 20,
      });

      const spawned: string[] = [];
      for (const schedule of due) {
        const nextKey = schedule.nextRunAt
          ? new Date(schedule.nextRunAt).toISOString()
          : "now";
        const [post] = await db
          .insert(schema.posts)
          .values({
            brandId: schedule.brandId,
            scheduleId: schedule.id,
            brief: schedule.briefTemplate,
            platforms: schedule.platforms ?? ["instagram"],
            status: "generating",
            scheduledAt: new Date(),
            idempotencyKey: `sched:${schedule.id}:${nextKey}`,
          })
          .returning();

        await inngest.send({
          name: "post/generate",
          data: { postId: post.id },
        });

        const next = computeNextRunAt({
          runAt: schedule.runAt,
          cron: schedule.cron,
          intervalHours: schedule.intervalHours,
          nextRunAt: schedule.nextRunAt,
          lastRunAt: schedule.lastRunAt,
        });
        await db
          .update(schema.schedules)
          .set({
            lastRunAt: new Date(),
            nextRunAt: next,
            isActive: next !== null,
          })
          .where(eq(schema.schedules.id, schedule.id));

        spawned.push(post.id);
        log.info("schedule_tick_spawned", {
          scheduleId: schedule.id,
          postId: post.id,
          nextRunAt: next?.toISOString() ?? null,
        });
      }
      return { dueCount: due.length, spawned };
    });

    await step.run("check-reports", async () => {
      const db = getDb();
      const settings = await db.query.notificationSettings.findMany();
      for (const s of settings) {
        if (!s.reportEmail) continue;
        if (
          cadenceDue(
            s.reportCadence as "daily" | "every_2_days" | "weekly",
            s.lastReportAt ? new Date(s.lastReportAt) : null,
          )
        ) {
          await inngest.send({
            name: "report/send",
            data: { brandId: s.brandId },
          });
        }
      }
    });

    await step.run("publish-due-ready", async () => {
      const db = getDb();
      const now = new Date();
      const ready = await db.query.posts.findMany({
        where: and(
          eq(schema.posts.status, "ready"),
          lte(schema.posts.scheduledAt, now),
        ),
        limit: 10,
      });
      for (const post of ready) {
        await inngest.send({
          name: "post/publish",
          data: { postId: post.id },
        });
      }
      return { count: ready.length };
    });

    return { dueSchedules: result.dueCount };
  },
);
