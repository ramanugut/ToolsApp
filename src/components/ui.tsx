import Link from "next/link";
import { ReactNode } from "react";

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    draft: "badge-muted",
    scheduled: "badge-info",
    generating: "badge-warn",
    ready: "badge-info",
    publishing: "badge-warn",
    published: "badge-ok",
    failed: "badge-danger",
    open: "badge-info",
    pending_human: "badge-danger",
    closed: "badge-muted",
    hot: "badge-danger",
    new: "badge-info",
    qualified: "badge-ok",
    spam: "badge-muted",
    support: "badge-info",
    lead: "badge-warn",
    purchase_ready: "badge-danger",
    unknown: "badge-muted",
  };
  return <span className={`badge ${map[status] ?? "badge-muted"}`}>{status}</span>;
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {description ? <p className="muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Button({
  children,
  variant = "primary",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
}) {
  return (
    <button className={`btn btn-${variant}`} {...props}>
      {children}
    </button>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
}) {
  return (
    <Link href={href} className={`btn btn-${variant}`}>
      {children}
    </Link>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="kpi">
      <div className="kpi-value">{value}</div>
      <div className="kpi-label">{label}</div>
    </div>
  );
}
