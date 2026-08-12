"use client";

import { FormEvent, useEffect, useState } from "react";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import { api } from "@/lib/client";

type Message = {
  id: string;
  direction: "in" | "out";
  body: string;
  intent: string | null;
  isHotLead: boolean;
  repliedBy: string | null;
  createdAt: string;
};

type Conversation = {
  id: string;
  customerHandle: string | null;
  status: string;
  hasHotLead: boolean;
  messages: Message[];
};

export default function InboxPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [simBody, setSimBody] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const data = await api<{ conversations: Conversation[] }>("/api/inbox");
    setConversations(data.conversations);
    setSelected((prev) => prev ?? data.conversations[0]?.id ?? null);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
    const t = setInterval(() => {
      load().catch(() => undefined);
    }, 5000);
    return () => clearInterval(t);
  }, []);

  const active = conversations.find((c) => c.id === selected) ?? null;

  async function sendReply(e: FormEvent) {
    e.preventDefault();
    if (!active) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/inbox/${active.id}/reply`, {
        method: "POST",
        body: JSON.stringify({ body: reply }),
      });
      setReply("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function simulate(hot: boolean) {
    setBusy(true);
    setError("");
    try {
      await api("/api/inbox/simulate", {
        method: "POST",
        body: JSON.stringify({
          body:
            simBody ||
            (hot
              ? "I want to buy today — can you send an invoice for the pro package?"
              : "What are your hours this week?"),
          customerHandle: "test_user",
          kind: "comment",
        }),
      });
      setSimBody("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Inbox"
        description="Agent triages noise. Hot leads escalate to you."
      />
      {error ? <p className="error">{error}</p> : null}

      <div className="stack">
        <div className="panel">
          <h2 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>
            Simulate inbound (dev)
          </h2>
          <div className="form">
            <label>
              Message
              <input
                value={simBody}
                onChange={(e) => setSimBody(e.target.value)}
                placeholder="Optional custom message"
              />
            </label>
            <div className="row-actions">
              <Button disabled={busy} variant="secondary" onClick={() => simulate(false)}>
                Simulate FAQ
              </Button>
              <Button disabled={busy} onClick={() => simulate(true)}>
                Simulate hot lead
              </Button>
            </div>
          </div>
        </div>

        <div
          className="panel inbox-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(200px,280px) 1fr",
            gap: "1rem",
          }}
        >
          <div className="stack">
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                className="thread"
                style={{
                  textAlign: "left",
                  cursor: "pointer",
                  borderColor:
                    selected === c.id ? "rgba(45,212,191,0.5)" : undefined,
                }}
                onClick={() => setSelected(c.id)}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <strong>{c.customerHandle ?? "Unknown"}</strong>
                  {c.hasHotLead ? (
                    <StatusBadge status="hot" />
                  ) : (
                    <StatusBadge status={c.status} />
                  )}
                </div>
              </button>
            ))}
            {conversations.length === 0 ? (
              <p className="muted">No conversations yet.</p>
            ) : null}
          </div>

          <div>
            {active ? (
              <div className="stack">
                <div>
                  {active.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`msg ${m.direction === "in" ? "msg-in" : "msg-out"}`}
                    >
                      <div
                        style={{ display: "flex", gap: 8, marginBottom: 4 }}
                      >
                        {m.intent ? <StatusBadge status={m.intent} /> : null}
                        {m.isHotLead ? <StatusBadge status="hot" /> : null}
                        {m.repliedBy ? (
                          <span className="muted" style={{ fontSize: "0.75rem" }}>
                            via {m.repliedBy}
                          </span>
                        ) : null}
                      </div>
                      {m.body}
                    </div>
                  ))}
                </div>
                <form className="form" onSubmit={sendReply}>
                  <label>
                    Manual reply
                    <textarea
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      required
                    />
                  </label>
                  <Button type="submit" disabled={busy}>
                    Send reply
                  </Button>
                </form>
              </div>
            ) : (
              <p className="muted">Select a thread</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
