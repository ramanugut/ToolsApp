"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/posts", label: "Posts" },
  { href: "/schedule", label: "Schedule" },
  { href: "/inbox", label: "Inbox" },
  { href: "/leads", label: "Leads" },
  { href: "/settings", label: "Settings" },
];

export function AppNav() {
  const pathname = usePathname();
  return (
    <aside
      style={{
        borderRight: "1px solid var(--border)",
        padding: "1.25rem 1rem",
        background: "color-mix(in srgb, var(--bg-elevated) 80%, transparent)",
      }}
    >
      <div style={{ marginBottom: "1.5rem" }}>
        <div
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "1.35rem",
            fontWeight: 650,
          }}
        >
          BrandOps
        </div>
        <div className="muted" style={{ fontSize: "0.8rem" }}>
          Sales & Marketing dept
        </div>
      </div>
      <nav style={{ display: "grid", gap: "0.25rem" }}>
        {LINKS.map((l) => {
          const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
          return (
            <Link
              key={l.href}
              href={l.href}
              style={{
                padding: "0.55rem 0.7rem",
                borderRadius: 6,
                background: active ? "var(--bg-soft)" : "transparent",
                color: active ? "var(--text)" : "var(--text-muted)",
                fontWeight: active ? 600 : 500,
              }}
            >
              {l.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
