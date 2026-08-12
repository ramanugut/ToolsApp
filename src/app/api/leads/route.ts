import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { withOwner } from "@/lib/api";

export async function GET(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand }) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(schema.leads)
        .where(eq(schema.leads.brandId, brand!.id))
        .orderBy(desc(schema.leads.createdAt))
        .limit(100);
      return NextResponse.json({ leads: rows });
    },
    { requireBrand: true },
  );
}
