import { SignJWT } from "jose";
import { NextResponse } from "next/server";
import { requireSessionUser, error } from "@/lib/api";
import { env } from "@/lib/env";
import { metaOAuthUrl } from "@/lib/meta";

export async function GET() {
  const { user, response } = await requireSessionUser();
  if (!user) return response!;
  if (!env.metaAppId()) return error("META_APP_ID not configured", 500);

  const secret = new TextEncoder().encode(
    env.nextAuthSecret() || "dev-secret",
  );
  const state = await new SignJWT({ uid: user.id })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("15m")
    .sign(secret);

  return NextResponse.redirect(metaOAuthUrl(state));
}
