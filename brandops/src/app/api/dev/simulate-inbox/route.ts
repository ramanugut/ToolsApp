import { z } from "zod";
import {
  assertCsrf,
  error,
  getOwnerBrand,
  json,
  requireSessionUser,
} from "@/lib/api";
import { inngest } from "@/inngest/client";

/**
 * Dev/test helper to exercise inbox → triage → Telegram without Meta webhooks.
 */
const schema = z.object({
  body: z.string().min(1),
  customerHandle: z.string().optional(),
  kind: z.enum(["comment", "dm"]).optional(),
});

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

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error(parsed.error.message);

  const externalThreadId = `${parsed.data.kind === "dm" ? "dm" : "comment"}:sim-${Date.now()}`;
  await inngest.send({
    name: "inbox/ingest",
    data: {
      brandId: brand.id,
      platform: "instagram",
      externalThreadId,
      externalMessageId: `sim-${crypto.randomUUID()}`,
      customerHandle: parsed.data.customerHandle || "test_user",
      body: parsed.data.body,
      kind: parsed.data.kind || "comment",
    },
  });

  return json({ ok: true, externalThreadId });
}
