"use client";

import { useEffect, useState } from "react";
import { PageHeader, StatusBadge } from "@/components/ui";
import { api } from "@/lib/client";

type Lead = {
  id: string;
  score: number;
  stage: string;
  summary: string | null;
  createdAt: string;
};

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ leads: Lead[] }>("/api/leads")
      .then((d) => setLeads(d.leads))
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <PageHeader
        title="Leads"
        description="Simple stages — not a full CRM."
      />
      {error ? <p className="error">{error}</p> : null}
      <div className="panel">
        {leads.length === 0 ? (
          <p className="muted">No leads yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Summary</th>
                <th>Stage</th>
                <th>Score</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id}>
                  <td>{l.summary ?? "—"}</td>
                  <td>
                    <StatusBadge status={l.stage} />
                  </td>
                  <td>{l.score}</td>
                  <td className="muted">
                    {new Date(l.createdAt).toLocaleString()}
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
