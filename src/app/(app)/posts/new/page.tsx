"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, PageHeader } from "@/components/ui";
import { api } from "@/lib/client";

export default function NewPostPage() {
  const router = useRouter();
  const [brief, setBrief] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { post } = await api<{ post: { id: string } }>("/api/posts", {
        method: "POST",
        body: JSON.stringify({
          brief,
          scheduledAt: scheduledAt
            ? new Date(scheduledAt).toISOString()
            : null,
        }),
      });
      router.push(`/posts/${post.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <PageHeader title="New post" description="Draft a brief, then generate assets." />
      <div className="panel">
        <form className="form" onSubmit={onSubmit}>
          <label>
            Brief
            <textarea
              required
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Announce spring sale on consulting packages…"
            />
          </label>
          <label>
            Schedule (optional)
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <Button type="submit" disabled={loading}>
            Create draft
          </Button>
        </form>
      </div>
    </div>
  );
}
