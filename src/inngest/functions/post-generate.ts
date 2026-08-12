import { eq } from "drizzle-orm";
import { inngest } from "@/inngest/client";
import { getDb, schema } from "@/db";
import { generateCaption } from "@/lib/groq";
import { generateMarketingImage } from "@/lib/workers-ai";
import { log } from "@/lib/logger";

export const postGenerate = inngest.createFunction(
  {
    id: "post-generate",
    retries: 3,
    concurrency: { limit: 2 },
    triggers: [{ event: "post/generate" }],
  },
  async ({ event, step }) => {
    const { postId } = event.data;
    // IDs only — never tokens in event payloads

    const ctx = await step.run("load-post-brand", async () => {
      const db = getDb();
      const post = await db.query.posts.findFirst({
        where: eq(schema.posts.id, postId),
      });
      if (!post) throw new Error(`Post not found: ${postId}`);
      // Idempotent: skip if already has assets
      if (
        post.caption &&
        post.imageUrl &&
        (post.status === "ready" ||
          post.status === "published" ||
          post.status === "publishing")
      ) {
        return { post, brand: null, skip: true as const };
      }
      const brand = await db.query.brands.findFirst({
        where: eq(schema.brands.id, post.brandId),
      });
      if (!brand) throw new Error("Brand not found");
      await db
        .update(schema.posts)
        .set({ status: "generating", updatedAt: new Date() })
        .where(eq(schema.posts.id, postId));
      return { post, brand, skip: false as const };
    });

    if (ctx.skip || !ctx.brand) {
      return { postId, skipped: true };
    }

    const copy = await step.run("generate-caption", async () => {
      return generateCaption({
        brandName: ctx.brand!.name,
        voicePrompt: ctx.brand!.voicePrompt,
        offer: ctx.brand!.offer,
        cta: ctx.brand!.cta,
        brief: ctx.post.brief,
      });
    });

    const image = await step.run("generate-image", async () => {
      try {
        return await generateMarketingImage(copy.imagePrompt);
      } catch (e) {
        log.warn("image_gen_failed_degrade", {
          postId,
          error: e instanceof Error ? e.message : String(e),
        });
        // Degrade to draft-ready caption only; UI can retry image
        return { imageUrl: null as string | null, prompt: copy.imagePrompt };
      }
    });

    await step.run("persist-assets", async () => {
      const db = getDb();
      const scheduledAt = ctx.post.scheduledAt
        ? new Date(ctx.post.scheduledAt as unknown as string)
        : null;
      const dueNow = !scheduledAt || scheduledAt.getTime() <= Date.now();
      const status = image.imageUrl
        ? scheduledAt && !dueNow
          ? "scheduled"
          : "ready"
        : "draft";
      await db
        .update(schema.posts)
        .set({
          caption: copy.caption,
          imagePrompt: image.prompt,
          imageUrl: image.imageUrl,
          status,
          errorMessage: image.imageUrl
            ? null
            : "Image generation failed — caption saved; retry generate",
          updatedAt: new Date(),
        })
        .where(eq(schema.posts.id, postId));

      if (image.imageUrl && dueNow) {
        await inngest.send({
          name: "post/publish",
          data: { postId },
        });
      }
      log.info("post_generated", { postId, status });
    });

    return { postId, ok: true };
  },
);
