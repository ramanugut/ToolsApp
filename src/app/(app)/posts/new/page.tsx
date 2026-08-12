"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client-api";

export default function NewPostPage() {
  const router = useRouter();
  const [brief, setBrief] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function create(andGenerate: boolean) {
    setLoading(true);
    setError(null);
    try {
      const { post } = await api<{ post: { id: string } }>("/api/posts", {
        method: "POST",
        body: JSON.stringify({
          brief,
          platforms: ["instagram"],
          scheduledAt: scheduledAt
            ? new Date(scheduledAt).toISOString()
            : null,
        }),
      });
      if (andGenerate) {
        await api(`/api/posts/${post.id}/generate`, {
          method: "POST",
          body: "{}",
        });
      }
      router.push(`/posts/${post.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">New post</h1>
      <p className="page-sub">Draft a brief — generate caption + image just in time.</p>
      <div className="panel" style={{ maxWidth: 640 }}>
        <div className="field">
          <label htmlFor="brief">Brief</label>
          <textarea
            id="brief"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="e.g. Promote spring consulting package with social proof"
            required
          />
        </div>
        <div className="field">
          <label htmlFor="when">Schedule (optional)</label>
          <input
            id="when"
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
          />
        </div>
        {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button
            className="btn btn-primary"
            type="button"
            disabled={loading || !brief.trim()}
            onClick={() => create(true)}
          >
            Create & generate
          </button>
          <button
            className="btn btn-secondary"
            type="button"
            disabled={loading || !brief.trim()}
            onClick={() => create(false)}
          >
            Save draft
          </button>
        </div>
      </div>
    </div>
  );
}
