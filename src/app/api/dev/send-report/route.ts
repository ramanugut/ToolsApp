import {
  assertCsrf,
  error,
  getOwnerBrand,
  json,
  requireSessionUser,
} from "@/lib/api";
import { inngest } from "@/inngest/client";

export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEV_SIMULATE !== "1") {
    return error("Not available", 404);
  }
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  const brand = await getOwnerBrand(user.id);
  if (!brand) return error("Brand required", 400);

  await inngest.send({
    name: "report/send",
    data: { brandId: brand.id },
  });
  return json({ ok: true });
}
