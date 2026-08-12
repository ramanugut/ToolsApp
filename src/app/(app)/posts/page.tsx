"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client-api";
import { StatusBadge } from "@/components/StatusBadge";

type Post = {
  id: string;
  brief: string;
  status: string;
  scheduledAt?: string | null;
  publishedAt?: string | null;
  errorMessage?: string | null;
};

export default function PostsPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const data = await api<{ posts: Post[] }>("/api/posts");
      setPosts(data.posts);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function retry(id: string) {
    await api(`/api/posts/${id}/publish`, { method: "POST", body: "{}" });
    await load();
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "1rem",
          flexWrap: "wrap",
        }}
      >
        <div>
          <h1 className="page-title">Posts</h1>
          <p className="page-sub">Create, generate, schedule, publish, retry.</p>
        </div>
        <Link className="btn btn-primary" href="/posts/new">
          Create post
        </Link>
      </div>
      {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Brief</th>
              <th>Status</th>
              <th>When</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {posts.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/posts/${p.id}`}>{p.brief.slice(0, 100)}</Link>
                  {p.errorMessage && (
                    <div className="muted" style={{ fontSize: "0.8rem" }}>
                      {p.errorMessage}
                    </div>
                  )}
                </td>
                <td>
                  <StatusBadge status={p.status} />
                </td>
                <td className="muted">
                  {p.publishedAt
                    ? `Published ${new Date(p.publishedAt).toLocaleString()}`
                    : p.scheduledAt
                      ? new Date(p.scheduledAt).toLocaleString()
                      : "—"}
                </td>
                <td>
                  {p.status === "failed" && (
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={() => retry(p.id)}
                    >
                      Retry
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {posts.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  No posts yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
