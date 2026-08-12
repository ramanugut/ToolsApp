import { NextRequest, NextResponse } from "next/server";
import { withOwner } from "@/lib/api";
import { inngest } from "@/inngest/client";

export async function POST(req: NextRequest) {
  return withOwner(
    req,
    async ({ brand }) => {
      await inngest.send({
        name: "report/send",
        data: { brandId: brand!.id },
      });
      return NextResponse.json({ ok: true });
    },
    { requireBrand: true },
  );
}
