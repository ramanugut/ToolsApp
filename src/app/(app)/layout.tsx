import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getOwnerBrand, requireUser } from "@/lib/auth";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  if (!user) redirect("/login");
  const brand = await getOwnerBrand(user.id);

  return <AppShell brandName={brand?.name}>{children}</AppShell>;
}
