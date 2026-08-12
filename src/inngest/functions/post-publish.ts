import { and, eq, gte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { inngest } from "@/inngest/client";
import { logJob } from "@/lib/logger";
import {
  decryptToken,
  encryptToken,
  InstagramPublisher,
  refreshLongLivedToken,
  remainingPublishQuota,
} from "@/lib/meta";
import { publishFailAlert, sendTelegramMessage } from "@/lib/telegram";

const MAX_ATTEMPTS = 3;

export const postPublish = inngest.createFunction(
  {
    id: "post-publish",
    retries: 3,
    triggers: [{ event: "post/publish" }],
    concurrency: { limit: 1 },
  },
  async ({ event, step }) => {
    const postId = event.data.postId as string;

    const ctx = await step.run("load-publish-context", async () => {
      const db = getDb();
      const [post] = await db
        .select()
        .from(schema.posts)
        .where(eq(schema.posts.id, postId))
        .limit(1);
      if (!post) throw new Error(`Post not found: ${postId}`);

      // Idempotent success
      if (post.status === "published" && post.externalIdsJson?.igMediaId) {
        return { alreadyPublished: true as const, post, brand: null, account: null, settings: null, quota: 0 };
      }

      const [brand] = await db
        .select()
        .from(schema.brands)
        .where(eq(schema.brands.id, post.brandId))
        .limit(1);

      const [account] = await db
        .select()
        .from(schema.socialAccounts)
        .where(
          and(
            eq(schema.socialAccounts.brandId, post.brandId),
            eq(schema.socialAccounts.platform, "instagram"),
          ),
        )
        .limit(1);

      const [settings] = await db
        .select()
        .from(schema.notificationSettings)
        .where(eq(schema.notificationSettings.brandId, post.brandId))
        .limit(1);

      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const published = await db
        .select({ id: schema.posts.id })
        .from(schema.posts)
        .where(
          and(
            eq(schema.posts.brandId, post.brandId),
            eq(schema.posts.status, "published"),
            gte(schema.posts.publishedAt, since),
          ),
        );

      return {
        alreadyPublished: false as const,
        post,
        brand,
        account,
        settings,
        quota: remainingPublishQuota(published.length),
      };
    });

    if (ctx.alreadyPublished) {
      return { postId, skipped: true };
    }

    if (!ctx.account?.igUserId) {
      await step.run("fail-no-account", async () => {
        const db = getDb();
        await db
          .update(schema.posts)
          .set({
            status: "failed",
            errorMessage: "No Instagram account connected",
            updatedAt: new Date(),
          })
          .where(eq(schema.posts.id, postId));
      });
      throw new Error("No Instagram account connected");
    }

    if (ctx.quota <= 0) {
      await step.run("fail-quota", async () => {
        const db = getDb();
        await db
          .update(schema.posts)
          .set({
            status: "failed",
            errorMessage: "Instagram 100 publishes / 24h quota exhausted",
            updatedAt: new Date(),
          })
          .where(eq(schema.posts.id, postId));
      });
      throw new Error("IG publish quota exhausted");
    }

    if (!ctx.post.imageUrl || !ctx.post.caption) {
      throw new Error("Post missing caption or imageUrl");
    }

    try {
      const result = await step.run("meta-publish", async () => {
        const db = getDb();
        await db
          .update(schema.posts)
          .set({
            status: "publishing",
            publishAttempts: (ctx.post.publishAttempts ?? 0) + 1,
            updatedAt: new Date(),
          })
          .where(eq(schema.posts.id, postId));

        let token = decryptToken(ctx.account!.accessTokenEncrypted);
        const expiresAt = ctx.account!.tokenExpiresAt
          ? new Date(ctx.account!.tokenExpiresAt)
          : null;
        // Refresh when within 7 days of expiry
        if (expiresAt && expiresAt.getTime() - Date.now() < 7 * 24 * 60 * 60 * 1000) {
          try {
            const refreshed = await refreshLongLivedToken(token);
            token = refreshed.accessToken;
            await db
              .update(schema.socialAccounts)
              .set({
                accessTokenEncrypted: encryptToken(token),
                tokenExpiresAt: refreshed.expiresAt,
                status: "connected",
                updatedAt: new Date(),
              })
              .where(eq(schema.socialAccounts.id, ctx.account!.id));
          } catch (refreshErr) {
            logJob(
              "post.publish",
              { postId },
              refreshErr instanceof Error
                ? refreshErr.message
                : "token refresh failed",
            );
          }
        }

        const publisher = new InstagramPublisher();
        return publisher.publishImage({
          igUserId: ctx.account!.igUserId!,
          accessToken: token,
          imageUrl: ctx.post.imageUrl!,
          caption: ctx.post.caption!,
        });
      });

      await step.run("mark-published", async () => {
        const db = getDb();
        await db
          .update(schema.posts)
          .set({
            status: "published",
            publishedAt: new Date(),
            externalIdsJson: {
              ...(ctx.post.externalIdsJson ?? {}),
              igCreationId: result.creationId,
              igMediaId: result.mediaId,
            },
            errorMessage: null,
            updatedAt: new Date(),
          })
          .where(eq(schema.posts.id, postId));
        logJob("post.publish", { postId }, "published");
      });

      return { postId, mediaId: result.mediaId };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const attempts = (ctx.post.publishAttempts ?? 0) + 1;

      await step.run("mark-failed", async () => {
        const db = getDb();
        await db
          .update(schema.posts)
          .set({
            status: attempts >= MAX_ATTEMPTS ? "failed" : "ready",
            errorMessage: message,
            publishAttempts: attempts,
            updatedAt: new Date(),
          })
          .where(eq(schema.posts.id, postId));
        logJob("post.publish", { postId, attempts }, message);
      });

      if (
        attempts >= MAX_ATTEMPTS &&
        ctx.settings?.notifyOnPublishFail &&
        ctx.settings.telegramChatId
      ) {
        await step.run("telegram-fail", async () => {
          await sendTelegramMessage(
            ctx.settings!.telegramChatId!,
            publishFailAlert({
              brandName: ctx.brand?.name ?? "Brand",
              postId,
              error: message,
            }),
          );
        });
      }

      throw err;
    }
  },
);
