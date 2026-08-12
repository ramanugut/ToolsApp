"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import { api } from "@/lib/client";

type Post = {
  id: string;
  brief: string;
  caption: string | null;
  imageUrl: string | null;
  imagePrompt: string | null;
  status: string;
  scheduledAt: string | null;
  publishedAt: string | null;
  errorMessage: string | null;
};

export default function PostDetailPage() {
  const params = useParams<{ id: string }>();
  const [post, setPost] = useState<Post | null>(null);
  const [caption, setCaption] = useState("");
  const [brief, setBrief] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const data = await api<{ post: Post }>(`/api/posts/${params.id}`);
    setPost(data.post);
    setCaption(data.post.caption ?? "");
    setBrief(data.post.brief);
    setScheduledAt(
      data.post.scheduledAt
        ? new Date(data.post.scheduledAt).toISOString().slice(0, 16)
        : "",
    );
  }, [params.id]);

  useEffect(() => {
    load().catch((e) => setError(e.message));
    const t = setInterval(() => {
      load().catch(() => undefined);
    }, 4000);
    return () => clearInterval(t);
  }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/posts/${params.id}`, {
        method: "PATCH",
        body: JSON.stringify({ caption, brief }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function generate() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/posts/${params.id}/generate`, {
        method: "POST",
        body: "{}",
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function schedule() {
    if (!scheduledAt) {
      setError("Pick a schedule time");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(`/api/posts/${params.id}/schedule`, {
        method: "POST",
        body: JSON.stringify({
          scheduledAt: new Date(scheduledAt).toISOString(),
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/posts/${params.id}/publish`, {
        method: "POST",
        body: "{}",
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  if (!post) {
    return <p className="muted">{error || "Loading…"}</p>;
  }

  return (
    <div>
      <PageHeader
        title="Post"
        description="Generate → edit → schedule / publish."
        action={<StatusBadge status={post.status} />}
      />
      {error ? <p className="error">{error}</p> : null}
      {post.errorMessage ? <p className="error">{post.errorMessage}</p> : null}

      <div className="stack">
        <div className="panel">
          <form className="form" onSubmit={save}>
            <label>
              Brief
              <textarea value={brief} onChange={(e) => setBrief(e.target.value)} />
            </label>
            <label>
              Caption
              <textarea value={caption} onChange={(e) => setCaption(e.target.value)} />
            </label>
            <label>
              Schedule
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </label>
            <div className="row-actions">
              <Button type="submit" variant="secondary" disabled={busy}>
                Save edits
              </Button>
              <Button type="button" disabled={busy} onClick={generate}>
                Generate
              </Button>
              <Button type="button" variant="secondary" disabled={busy} onClick={schedule}>
                Schedule
              </Button>
              <Button type="button" disabled={busy} onClick={publish}>
                {post.status === "failed" ? "Retry publish" : "Publish now"}
              </Button>
            </div>
          </form>
        </div>

        {post.imageUrl ? (
          <div className="panel">
            <h2 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>Image</h2>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.imageUrl}
              alt="Generated marketing"
              style={{ maxWidth: "100%", borderRadius: 12, border: "1px solid var(--line)" }}
            />
            {post.imagePrompt ? (
              <p className="muted" style={{ marginTop: "0.75rem" }}>
                Prompt: {post.imagePrompt}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
