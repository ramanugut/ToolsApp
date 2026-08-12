import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withOwner } from "@/lib/api";
import { inngest } from "@/inngest/client";

/** Dev helper to simulate an inbound comment/DM for acceptance testing. */
const bodySchema = z.object({
  body: z.string().min(1),
  customerHandle: z.string().optional(),
  kind: z.enum(["comment", "dm"]).optional().default("comment"),
});

export async function POST(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand, req: r }) => {
      if (process.env.NODE_ENV === "production" && process.env.ALLOW_INBOX_SIMULATE !== "1") {
        return NextResponse.json({ error: "Disabled in production" }, { status: 403 });
      }
      const parsed = bodySchema.safeParse(await r.json());
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid input" }, { status: 400 });
      }
      const thread =
        parsed.data.kind === "dm"
          ? `dm:sim-${Date.now()}`
          : `comment:sim-${Date.now()}`;

      await inngest.send({
        name: "inbox/ingest",
        data: {
          brandId: brand!.id,
          platform: "instagram",
          externalThreadId: thread,
          externalMessageId: `sim-${Date.now()}`,
          body: parsed.data.body,
          customerHandle: parsed.data.customerHandle ?? "test_user",
          kind: parsed.data.kind,
        },
      });

      return NextResponse.json({ ok: true, thread });
    },
    { requireBrand: true },
  );
}
