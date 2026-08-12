import { NextResponse } from "next/server";
import { getOwnerBrand, requireUser } from "@/lib/auth";

export async function GET() {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const brand = await getOwnerBrand(user.id);
  return NextResponse.json({
    user: { id: user.id, email: user.email },
    brand: brand
      ? {
          id: brand.id,
          name: brand.name,
          onboardingComplete: brand.onboardingComplete,
        }
      : null,
  });
}
