"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, ButtonLink, PageHeader, StatusBadge } from "@/components/ui";
import { api } from "@/lib/client";

type Post = {
  id: string;
  brief: string;
  caption: string | null;
  imageUrl: string | null;
  status: string;
  scheduledAt: string | null;
  publishedAt: string | null;
  errorMessage: string | null;
};

export default function PostsPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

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

  async function action(id: string, path: string) {
    setBusy(id + path);
    setError("");
    try {
      await api(`/api/posts/${id}/${path}`, { method: "POST", body: "{}" });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Posts"
        description="Create, generate, schedule, publish, retry."
        action={<ButtonLink href="/posts/new">New post</ButtonLink>}
      />
      {error ? <p className="error">{error}</p> : null}
      <div className="panel">
        {posts.length === 0 ? (
          <p className="muted">No posts yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Brief</th>
                <th>Status</th>
                <th>Schedule</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/posts/${p.id}`}>{p.brief.slice(0, 70)}</Link>
                    {p.errorMessage ? (
                      <div className="error" style={{ fontSize: "0.8rem" }}>
                        {p.errorMessage}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="muted">
                    {p.scheduledAt
                      ? new Date(p.scheduledAt).toLocaleString()
                      : "—"}
                  </td>
                  <td>
                    <div className="row-actions">
                      <Button
                        variant="secondary"
                        disabled={busy !== null}
                        onClick={() => action(p.id, "generate")}
                      >
                        Generate
                      </Button>
                      {(p.status === "ready" || p.status === "failed") && (
                        <Button
                          disabled={busy !== null}
                          onClick={() => action(p.id, "publish")}
                        >
                          {p.status === "failed" ? "Retry" : "Publish"}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
