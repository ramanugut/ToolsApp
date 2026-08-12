import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";

export async function GET(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand }) => {
      const db = getDb();
      const accounts = await db
        .select({
          id: schema.socialAccounts.id,
          platform: schema.socialAccounts.platform,
          pageId: schema.socialAccounts.pageId,
          igUserId: schema.socialAccounts.igUserId,
          status: schema.socialAccounts.status,
          tokenExpiresAt: schema.socialAccounts.tokenExpiresAt,
        })
        .from(schema.socialAccounts)
        .where(eq(schema.socialAccounts.brandId, brand!.id));
      return NextResponse.json({ accounts });
    },
    { requireBrand: true },
  );
}
