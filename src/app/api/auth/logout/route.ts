import { NextRequest, NextResponse } from "next/server";
import { assertCsrf, clearSessionCookie } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    assertCsrf(req);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 403 });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
