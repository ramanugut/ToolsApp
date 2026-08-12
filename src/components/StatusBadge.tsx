const MAP: Record<string, string> = {
  draft: "badge",
  scheduled: "badge badge-warn",
  generating: "badge badge-warn",
  ready: "badge badge-ok",
  publishing: "badge badge-warn",
  published: "badge badge-ok",
  failed: "badge badge-hot",
  open: "badge",
  pending_human: "badge badge-hot",
  closed: "badge",
  hot: "badge badge-hot",
  connected: "badge badge-ok",
  expired: "badge badge-warn",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={MAP[status] ?? "badge"}>{status.replaceAll("_", " ")}</span>;
}
