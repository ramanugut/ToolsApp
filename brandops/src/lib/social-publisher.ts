import {
  publishFacebookPagePhoto,
  publishInstagramImage,
  refreshPageTokenIfNeeded,
} from "@/lib/meta";
import { decrypt, encrypt } from "@/lib/encryption";
import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import { log } from "@/lib/logger";

export interface PublishResult {
  platform: "instagram" | "facebook";
  externalIds: Record<string, string>;
}

/**
 * Isolates Meta Graph publishing behind a stable interface
 * (mitigates Instagram API policy churn).
 */
export class SocialPublisher {
  async publishPost(input: {
    brandId: string;
    platforms: string[];
    imageUrl: string;
    caption: string;
  }): Promise<PublishResult[]> {
    const db = getDb();
    const accounts = await db.query.socialAccounts.findMany({
      where: eq(schema.socialAccounts.brandId, input.brandId),
    });
    const results: PublishResult[] = [];

    for (const platform of input.platforms) {
      const account = accounts.find((a) => a.platform === platform);
      if (!account) {
        throw new Error(`No connected ${platform} account`);
      }
      let token = decrypt(account.accessTokenEncrypted);
      const refreshed = await refreshPageTokenIfNeeded({
        token,
        expiresAt: account.tokenExpiresAt,
      });
      if (refreshed.refreshed) {
        token = refreshed.token;
        await db
          .update(schema.socialAccounts)
          .set({
            accessTokenEncrypted: encrypt(token),
            tokenExpiresAt: refreshed.expiresAt,
            updatedAt: new Date(),
          })
          .where(eq(schema.socialAccounts.id, account.id));
      }

      if (platform === "instagram") {
        if (!account.igUserId) throw new Error("Missing ig_user_id");
        const pub = await publishInstagramImage({
          igUserId: account.igUserId,
          accessToken: token,
          imageUrl: input.imageUrl,
          caption: input.caption,
        });
        results.push({
          platform: "instagram",
          externalIds: {
            ig_container_id: pub.containerId,
            ig_media_id: pub.mediaId,
          },
        });
        log.info("published_instagram", {
          brandId: input.brandId,
          mediaId: pub.mediaId,
        });
      } else if (platform === "facebook") {
        if (!account.pageId) throw new Error("Missing page_id");
        const pub = await publishFacebookPagePhoto({
          pageId: account.pageId,
          accessToken: token,
          imageUrl: input.imageUrl,
          caption: input.caption,
        });
        results.push({
          platform: "facebook",
          externalIds: { fb_post_id: pub.postId },
        });
      }
    }
    return results;
  }
}

export const socialPublisher = new SocialPublisher();
