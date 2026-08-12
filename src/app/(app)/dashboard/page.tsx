"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client-api";
import { StatusBadge } from "@/components/StatusBadge";

type Dash = {
  postsToday: number;
  scheduledAhead: number;
  openInbox: number;
  hotLeads: number;
  recentPosts: Array<{
    id: string;
    brief: string;
    status: string;
    scheduledAt?: string | null;
  }>;
  schedules: Array<{ id: string; name: string; nextRunAt?: string | null }>;
  igPublishQuotaHint?: string;
};

export default function DashboardPage() {
  const [data, setData] = useState<Dash | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Dash>("/api/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <div>
        <h1 className="page-title">Dashboard</h1>
        <p style={{ color: "var(--danger)" }}>{error}</p>
        <p className="muted">
          If this is a fresh install, complete{" "}
          <Link href="/onboarding">onboarding</Link> and set DATABASE_URL.
        </p>
      </div>
    );
  }

  if (!data) return <p className="muted">Loading…</p>;

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: "1rem",
          flexWrap: "wrap",
          alignItems: "flex-start",
        }}
      >
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-sub">Today’s pulse for one brand.</p>
        </div>
        <Link className="btn btn-primary" href="/posts/new">
          New post
        </Link>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: "0.75rem",
          marginBottom: "1.25rem",
        }}
      >
        {[
          ["Posts today", data.postsToday],
          ["Scheduled ahead", data.scheduledAhead],
          ["Open inbox", data.openInbox],
          ["Hot leads", data.hotLeads],
        ].map(([label, value]) => (
          <div className="panel kpi" key={String(label)}>
            <span className="muted">{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: "1rem",
        }}
      >
        <div className="panel">
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Recent posts</h2>
          {data.recentPosts.length === 0 ? (
            <p className="muted">No posts yet.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Brief</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.recentPosts.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/posts/${p.id}`}>{p.brief.slice(0, 80)}</Link>
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="panel">
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Autopilot</h2>
          {data.schedules?.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Next</th>
                </tr>
              </thead>
              <tbody>
                {data.schedules.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td className="muted">
                      {s.nextRunAt
                        ? new Date(s.nextRunAt).toLocaleString()
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">
              No active schedules.{" "}
              <Link href="/schedule">Create one</Link>.
            </p>
          )}
          {data.igPublishQuotaHint && (
            <p className="muted" style={{ marginTop: "0.75rem", fontSize: "0.8rem" }}>
              {data.igPublishQuotaHint}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
