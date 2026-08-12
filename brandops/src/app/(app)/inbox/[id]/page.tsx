"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/client-api";
import { StatusBadge } from "@/components/StatusBadge";

type Message = {
  id: string;
  direction: "in" | "out";
  body: string;
  intent: string | null;
  isHotLead: boolean;
  repliedBy: string | null;
  createdAt: string;
};

export default function InboxThreadPage() {
  const { id } = useParams<{ id: string }>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState("open");
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const data = await api<{
      conversation: { status: string };
      messages: Message[];
    }>(`/api/inbox/${id}`);
    setMessages(data.messages);
    setStatus(data.conversation.status);
  }

  useEffect(() => {
    void load().catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function send() {
    setError(null);
    try {
      await api(`/api/inbox/${id}/reply`, {
        method: "POST",
        body: JSON.stringify({ body: reply }),
      });
      setReply("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <div>
      <h1 className="page-title">Thread</h1>
      <p className="page-sub">
        <StatusBadge status={status} /> Manual reply overrides the agent.
      </p>
      <div className="panel" style={{ marginBottom: "1rem" }}>
        <div style={{ display: "grid", gap: "0.75rem" }}>
          {messages.map((m) => (
            <div
              key={m.id}
              style={{
                padding: "0.75rem",
                borderRadius: 6,
                background:
                  m.direction === "in" ? "var(--bg)" : "var(--bg-soft)",
                border: "1px solid var(--border)",
              }}
            >
              <div className="muted" style={{ fontSize: "0.75rem" }}>
                {m.direction === "in" ? "Customer" : m.repliedBy || "Out"} ·{" "}
                {new Date(m.createdAt).toLocaleString()}
                {m.isHotLead && (
                  <>
                    {" "}
                    <span className="badge badge-hot">hot lead</span>
                  </>
                )}
                {m.intent && <> · {m.intent}</>}
              </div>
              <div style={{ marginTop: "0.35rem" }}>{m.body}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="panel">
        <div className="field">
          <label htmlFor="reply">Your reply</label>
          <textarea
            id="reply"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
          />
        </div>
        {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
        <button
          className="btn btn-primary"
          type="button"
          disabled={!reply.trim()}
          onClick={send}
        >
          Send reply
        </button>
      </div>
    </div>
  );
}
