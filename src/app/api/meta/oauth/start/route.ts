import { SignJWT } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { getOwnerBrand, requireUser } from "@/lib/auth";
import { metaOAuthUrl } from "@/lib/meta";

export async function GET(req: NextRequest) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  const brand = await getOwnerBrand(user.id);
  if (!brand) {
    return NextResponse.redirect(new URL("/onboarding", req.url));
  }

  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "NEXTAUTH_SECRET missing" }, { status: 500 });
  }

  const state = await new SignJWT({ brandId: brand.id, userId: user.id })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("15m")
    .sign(new TextEncoder().encode(secret));

  try {
    const url = metaOAuthUrl(state);
    return NextResponse.redirect(url);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
