"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/client-api";
import { StatusBadge } from "@/components/StatusBadge";

type Post = {
  id: string;
  brief: string;
  caption: string | null;
  imageUrl: string | null;
  imagePrompt: string | null;
  status: string;
  scheduledAt: string | null;
  errorMessage: string | null;
  platforms: string[];
};

export default function PostDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [post, setPost] = useState<Post | null>(null);
  const [caption, setCaption] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const data = await api<{ post: Post }>(`/api/posts/${id}`);
    setPost(data.post);
    setCaption(data.post.caption ?? "");
    if (data.post.scheduledAt) {
      const d = new Date(data.post.scheduledAt);
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setScheduledAt(local);
    }
  }

  useEffect(() => {
    let cancelled = false;
    const refresh = () =>
      load().catch((e) => {
        if (!cancelled) setError(e.message);
      });
    void refresh();
    const t = setInterval(() => {
      void load().catch(() => undefined);
    }, 4000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function saveCaption() {
    await api(`/api/posts/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ caption }),
    });
    setMsg("Caption saved");
    await load();
  }

  async function generate() {
    setMsg("Generating…");
    await api(`/api/posts/${id}/generate`, { method: "POST", body: "{}" });
    await load();
  }

  async function schedule() {
    if (!scheduledAt) return;
    await api(`/api/posts/${id}/schedule`, {
      method: "POST",
      body: JSON.stringify({
        scheduledAt: new Date(scheduledAt).toISOString(),
      }),
    });
    setMsg("Scheduled");
    await load();
  }

  async function publish() {
    setMsg("Publishing…");
    await api(`/api/posts/${id}/publish`, { method: "POST", body: "{}" });
    await load();
  }

  if (error) return <p style={{ color: "var(--danger)" }}>{error}</p>;
  if (!post) return <p className="muted">Loading…</p>;

  return (
    <div>
      <h1 className="page-title">Post</h1>
      <p className="page-sub">
        <StatusBadge status={post.status} />{" "}
        <span className="muted">{post.platforms?.join(", ")}</span>
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.2fr 1fr",
          gap: "1rem",
        }}
      >
        <div className="panel">
          <div className="field">
            <label>Brief</label>
            <p style={{ margin: 0 }}>{post.brief}</p>
          </div>
          <div className="field">
            <label htmlFor="caption">Caption</label>
            <textarea
              id="caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="when">Schedule at</label>
            <input
              id="when"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          </div>
          {post.errorMessage && (
            <p style={{ color: "var(--danger)" }}>{post.errorMessage}</p>
          )}
          {msg && <p className="muted">{msg}</p>}
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button className="btn btn-secondary" type="button" onClick={saveCaption}>
              Save caption
            </button>
            <button className="btn btn-secondary" type="button" onClick={generate}>
              Generate
            </button>
            <button className="btn btn-secondary" type="button" onClick={schedule}>
              Schedule
            </button>
            <button className="btn btn-primary" type="button" onClick={publish}>
              Publish now
            </button>
          </div>
        </div>
        <div className="panel">
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Image</h2>
          {post.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.imageUrl}
              alt="Generated marketing"
              style={{
                width: "100%",
                borderRadius: 6,
                border: "1px solid var(--border)",
              }}
            />
          ) : (
            <p className="muted">No image yet — run Generate.</p>
          )}
          {post.imagePrompt && (
            <p className="muted" style={{ fontSize: "0.8rem", marginTop: "0.75rem" }}>
              Prompt: {post.imagePrompt}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
