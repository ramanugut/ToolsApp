import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getOwnerBrand, json, requireSessionUser } from "@/lib/api";

export async function GET() {
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return json({ leads: [] });
  const db = getDb();
  const leads = await db.query.leads.findMany({
    where: eq(schema.leads.brandId, brand.id),
    orderBy: [desc(schema.leads.createdAt)],
    limit: 200,
  });
  return json({ leads });
}
