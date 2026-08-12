import type { Brand, User } from "@/db/schema";
import {
  assertCsrf,
  getOwnerBrand,
  requireUser,
} from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";

export async function withOwner(
  req: NextRequest,
  handler: (ctx: {
    user: User;
    brand: Brand | null;
    req: NextRequest;
  }) => Promise<NextResponse>,
  opts?: { requireBrand?: boolean },
) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    try {
      assertCsrf(req);
    } catch (e) {
      return NextResponse.json({ error: String(e) }, { status: 403 });
    }
  }

  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const brand = await getOwnerBrand(user.id);
  if (opts?.requireBrand && !brand) {
    return NextResponse.json({ error: "Brand not configured" }, { status: 400 });
  }

  return handler({ user, brand, req });
}
