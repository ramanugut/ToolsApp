"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ButtonLink, Kpi, PageHeader, StatusBadge } from "@/components/ui";
import { api } from "@/lib/client";

type Dash = {
  kpis: {
    postsToday: number;
    scheduledAhead: number;
    openInbox: number;
    hotLeads: number;
    igPublishRemaining: number;
  };
  upcoming: Array<{
    id: string;
    brief: string;
    caption: string | null;
    status: string;
    scheduledAt: string | null;
  }>;
  instagramConnected: boolean;
};

export default function DashboardPage() {
  const [data, setData] = useState<Dash | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Dash>("/api/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Today’s posts, upcoming schedule, inbox pressure, hot leads."
        action={<ButtonLink href="/posts/new">Create post</ButtonLink>}
      />

      {error ? <p className="error">{error}</p> : null}

      {data ? (
        <>
          <div className="kpi-grid">
            <Kpi label="Posts today" value={data.kpis.postsToday} />
            <Kpi label="Scheduled ahead" value={data.kpis.scheduledAhead} />
            <Kpi label="Open inbox" value={data.kpis.openInbox} />
            <Kpi label="Hot leads" value={data.kpis.hotLeads} />
            <Kpi label="IG quota left (24h)" value={data.kpis.igPublishRemaining} />
          </div>

          {!data.instagramConnected ? (
            <div className="panel" style={{ marginBottom: "1rem" }}>
              Instagram not connected.{" "}
              <Link href="/settings">Connect in Settings →</Link>
            </div>
          ) : null}

          <div className="panel">
            <h2 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>
              Upcoming
            </h2>
            {data.upcoming.length === 0 ? (
              <p className="muted">No upcoming posts. Create one or add a schedule.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Brief</th>
                    <th>Status</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {data.upcoming.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <Link href={`/posts/${p.id}`}>
                          {p.brief.slice(0, 80)}
                        </Link>
                      </td>
                      <td>
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="muted">
                        {p.scheduledAt
                          ? new Date(p.scheduledAt).toLocaleString()
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : !error ? (
        <p className="muted">Loading…</p>
      ) : null}
    </div>
  );
}
