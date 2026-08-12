import { AppNav } from "@/components/AppNav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <AppNav />
      <main style={{ padding: "1.5rem", maxWidth: 1100 }}>{children}</main>
    </div>
  );
}
