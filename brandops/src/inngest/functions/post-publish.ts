import { eq } from "drizzle-orm";
import { inngest } from "@/inngest/client";
import { getDb, schema } from "@/db";
import { socialPublisher } from "@/lib/social-publisher";
import {
  formatPublishFailAlert,
  sendTelegramMessage,
} from "@/lib/telegram";
import { log } from "@/lib/logger";

const MAX_ATTEMPTS = 3;

export const postPublish = inngest.createFunction(
  {
    id: "post-publish",
    retries: 3,
    triggers: [{ event: "post/publish" }],
  },
  async ({ event, step }) => {
    const { postId } = event.data;

    const loaded = await step.run("load", async () => {
      const db = getDb();
      const post = await db.query.posts.findFirst({
        where: eq(schema.posts.id, postId),
      });
      if (!post) throw new Error("Post not found");
      if (post.status === "published") {
        return { skip: true as const, post, brand: null };
      }
      if (!post.caption || !post.imageUrl) {
        throw new Error("Post missing caption or image_url");
      }
      const brand = await db.query.brands.findFirst({
        where: eq(schema.brands.id, post.brandId),
      });
      await db
        .update(schema.posts)
        .set({
          status: "publishing",
          publishAttempts: (post.publishAttempts ?? 0) + 1,
          updatedAt: new Date(),
        })
        .where(eq(schema.posts.id, postId));
      return { skip: false as const, post, brand };
    });

    if (loaded.skip) return { postId, skipped: true };

    try {
      const results = await step.run("publish-social", async () => {
        return socialPublisher.publishPost({
          brandId: loaded.post.brandId,
          platforms: loaded.post.platforms ?? ["instagram"],
          imageUrl: loaded.post.imageUrl!,
          caption: loaded.post.caption!,
        });
      });

      await step.run("mark-published", async () => {
        const db = getDb();
        const external: Record<string, string> = {
          ...(loaded.post.externalIdsJson ?? {}),
        };
        for (const r of results) {
          Object.assign(external, r.externalIds);
        }
        await db
          .update(schema.posts)
          .set({
            status: "published",
            publishedAt: new Date(),
            externalIdsJson: external,
            errorMessage: null,
            updatedAt: new Date(),
          })
          .where(eq(schema.posts.id, postId));
        log.info("post_published", { postId, platforms: results.map((r) => r.platform) });
      });

      return { postId, ok: true };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await step.run("mark-failed-alert", async () => {
        const db = getDb();
        const attempts = (loaded.post.publishAttempts ?? 0) + 1;
        const failed = attempts >= MAX_ATTEMPTS;
        await db
          .update(schema.posts)
          .set({
            status: failed ? "failed" : "ready",
            errorMessage: message,
            updatedAt: new Date(),
          })
          .where(eq(schema.posts.id, postId));

        if (failed) {
          const settings = await db.query.notificationSettings.findFirst({
            where: eq(
              schema.notificationSettings.brandId,
              loaded.post.brandId,
            ),
          });
          if (
            settings?.notifyOnPublishFail &&
            settings.telegramChatId
          ) {
            await sendTelegramMessage(
              settings.telegramChatId,
              formatPublishFailAlert({
                brandName: loaded.brand?.name ?? "Brand",
                postId,
                error: message,
              }),
            );
          }
        }
        log.error("post_publish_failed", { postId, error: message, attempts });
      });
      throw e;
    }
  },
);
