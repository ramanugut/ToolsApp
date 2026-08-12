import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { inngest } from "@/inngest/client";
import { appUrl } from "@/lib/env";
import { generateCaption } from "@/lib/groq";
import { logJob } from "@/lib/logger";
import { generateMarketingImage } from "@/lib/workers-ai";

export const postGenerate = inngest.createFunction(
  {
    id: "post-generate",
    retries: 3,
    triggers: [{ event: "post/generate" }],
    concurrency: { limit: 2 },
  },
  async ({ event, step }) => {
    const postId = event.data.postId as string;

    const loaded = await step.run("load-post-brand", async () => {
      const db = getDb();
      const [row] = await db
        .select({
          post: schema.posts,
          brand: schema.brands,
        })
        .from(schema.posts)
        .innerJoin(schema.brands, eq(schema.posts.brandId, schema.brands.id))
        .where(eq(schema.posts.id, postId))
        .limit(1);
      if (!row) throw new Error(`Post not found: ${postId}`);
      return row;
    });

    // Idempotent: skip if already has assets
    if (loaded.post.caption && loaded.post.imageBase64) {
      await step.run("mark-ready-existing", async () => {
        const db = getDb();
        await db
          .update(schema.posts)
          .set({ status: "ready", updatedAt: new Date() })
          .where(eq(schema.posts.id, postId));
      });
    } else {
      await step.run("set-generating", async () => {
        const db = getDb();
        await db
          .update(schema.posts)
          .set({ status: "generating", updatedAt: new Date(), errorMessage: null })
          .where(eq(schema.posts.id, postId));
      });

      const copy = await step.run("groq-caption", async () => {
        return generateCaption({
          brandName: loaded.brand.name,
          voicePrompt: loaded.brand.voicePrompt,
          offer: loaded.brand.offer,
          cta: loaded.brand.cta,
          brief: loaded.post.brief,
        });
      });

      const image = await step.run("workers-ai-image", async () => {
        return generateMarketingImage(copy.imagePrompt);
      });

      await step.run("store-assets", async () => {
        const db = getDb();
        const publicUrl = `${appUrl()}/api/media/${postId}`;
        await db
          .update(schema.posts)
          .set({
            caption: copy.caption,
            imagePrompt: copy.imagePrompt,
            imageBase64: image.imageBase64,
            imageContentType: image.contentType,
            imageUrl: publicUrl,
            status: "ready",
            updatedAt: new Date(),
          })
          .where(eq(schema.posts.id, postId));
        logJob("post.generate", { postId }, "assets stored");
      });
    }

    const shouldPublish = await step.run("check-due", async () => {
      const db = getDb();
      const [post] = await db
        .select()
        .from(schema.posts)
        .where(eq(schema.posts.id, postId))
        .limit(1);
      if (!post) return false;
      if (!post.scheduledAt) return false;
      return post.scheduledAt.getTime() <= Date.now();
    });

    if (shouldPublish) {
      await step.sendEvent("publish-now", {
        name: "post/publish",
        data: { postId },
      });
    }

    return { postId, publishedQueued: shouldPublish };
  },
);
