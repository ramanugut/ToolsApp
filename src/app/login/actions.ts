"use server";

import { signIn } from "@/lib/auth";
import { AuthError } from "next-auth";

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const mode = String(formData.get("mode") ?? "login");
  const next = String(formData.get("next") ?? "/dashboard");

  try {
    await signIn("credentials", {
      email,
      password,
      mode,
      redirectTo: next.startsWith("/") ? next : "/dashboard",
    });
  } catch (e) {
    if (e instanceof AuthError) {
      return { error: "Invalid credentials or signup not allowed." };
    }
    throw e; // Next.js redirect throws
  }
  return { error: null };
}
