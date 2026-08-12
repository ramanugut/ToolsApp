import { inngest } from "@/inngest/client";
import { env } from "@/lib/env";
import { json, error } from "@/lib/api";

/**
 * Cloudflare Cron (wake only) → emit schedule/tick.
 * Keep handler tiny to stay within Workers free CPU budget.
 */
export async function POST(req: Request) {
  const secret = env.cronSecret();
  if (secret) {
    const header = req.headers.get("authorization");
    if (header !== `Bearer ${secret}`) {
      return error("Unauthorized", 401);
    }
  }
  await inngest.send({ name: "schedule/tick", data: {} });
  return json({ ok: true });
}

export async function GET(req: Request) {
  return POST(req);
}
