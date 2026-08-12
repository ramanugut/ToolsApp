"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { StatusBadge } from "@/components/StatusBadge";

type Lead = {
  id: string;
  score: number;
  stage: string;
  summary: string | null;
  createdAt: string;
};

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ leads: Lead[] }>("/api/leads")
      .then((d) => setLeads(d.leads))
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <h1 className="page-title">Leads</h1>
      <p className="page-sub">Simple stages — not a full CRM.</p>
      {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Stage</th>
              <th>Score</th>
              <th>Summary</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id}>
                <td>
                  <StatusBadge status={l.stage === "hot" ? "hot" : l.stage} />
                </td>
                <td>{l.score}</td>
                <td>{l.summary || "—"}</td>
                <td className="muted">
                  {new Date(l.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
            {leads.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  No leads yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
