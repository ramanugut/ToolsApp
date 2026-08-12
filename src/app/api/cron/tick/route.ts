import { NextRequest, NextResponse } from "next/server";
import { inngest } from "@/inngest/client";

/**
 * Cloudflare Cron wake endpoint — emits schedule/tick.
 * Protect with CRON_SECRET header.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("authorization");
  if (secret && header !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await inngest.send({ name: "schedule/tick", data: {} });
  return NextResponse.json({ ok: true });
}
