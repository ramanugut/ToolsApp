"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client-api";
import { StatusBadge } from "@/components/StatusBadge";

type Conv = {
  id: string;
  customerHandle: string | null;
  customerName: string | null;
  status: string;
  isHot: boolean;
  lastIntent: string | null;
  lastMessage: { body: string; createdAt: string } | null;
  lastMessageAt: string;
};

export default function InboxPage() {
  const [conversations, setConversations] = useState<Conv[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ conversations: Conv[] }>("/api/inbox")
      .then((d) => setConversations(d.conversations))
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <h1 className="page-title">Inbox</h1>
      <p className="page-sub">
        Agent handles noise. Hot leads stay pending for you.
      </p>
      {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Preview</th>
              <th>Intent</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {conversations.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/inbox/${c.id}`}>
                    {c.customerHandle || c.customerName || "Unknown"}
                  </Link>
                  {c.isHot && (
                    <>
                      {" "}
                      <span className="badge badge-hot">hot</span>
                    </>
                  )}
                </td>
                <td className="muted">
                  {c.lastMessage?.body?.slice(0, 80) ?? "—"}
                </td>
                <td>{c.lastIntent ?? "—"}</td>
                <td>
                  <StatusBadge status={c.status} />
                </td>
              </tr>
            ))}
            {conversations.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  No threads yet. Meta webhooks will land here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
