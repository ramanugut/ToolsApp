"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { StatusBadge } from "@/components/StatusBadge";

type Schedule = {
  id: string;
  name: string;
  briefTemplate: string;
  cron: string | null;
  intervalHours: number | null;
  nextRunAt: string | null;
  isActive: boolean;
};

export default function SchedulePage() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [name, setName] = useState("Daily IG post");
  const [briefTemplate, setBriefTemplate] = useState(
    "Share a helpful tip tied to our core offer",
  );
  const [intervalHours, setIntervalHours] = useState(24);
  const [cron, setCron] = useState("");
  const [upcoming, setUpcoming] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const data = await api<{ schedules: Schedule[] }>("/api/schedules");
    setSchedules(data.schedules);
  }

  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);

  async function create() {
    setError(null);
    try {
      const data = await api<{ schedule: Schedule; upcoming: string[] }>(
        "/api/schedules",
        {
          method: "POST",
          body: JSON.stringify({
            name,
            briefTemplate,
            intervalHours: cron ? null : intervalHours,
            cron: cron || null,
            platforms: ["instagram"],
          }),
        },
      );
      setUpcoming(data.upcoming);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  async function toggle(s: Schedule) {
    await api(`/api/schedules/${s.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !s.isActive }),
    });
    await load();
  }

  return (
    <div>
      <h1 className="page-title">Schedule</h1>
      <p className="page-sub">
        DB-driven autopilot. Content is generated at run time — never years ahead.
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "1rem",
        }}
      >
        <div className="panel">
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>New rule</h2>
          <div className="field">
            <label>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label>Brief template</label>
            <textarea
              value={briefTemplate}
              onChange={(e) => setBriefTemplate(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Interval hours (simple recurrence)</label>
            <input
              type="number"
              min={1}
              value={intervalHours}
              onChange={(e) => setIntervalHours(Number(e.target.value))}
              disabled={!!cron}
            />
          </div>
          <div className="field">
            <label>Or cron (UTC), e.g. 0 9 * * *</label>
            <input
              value={cron}
              onChange={(e) => setCron(e.target.value)}
              placeholder="optional"
            />
          </div>
          {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
          <button className="btn btn-primary" type="button" onClick={create}>
            Create schedule
          </button>
          {upcoming.length > 0 && (
            <div style={{ marginTop: "1rem" }}>
              <div className="muted">Next runs preview</div>
              <ul>
                {upcoming.map((u) => (
                  <li key={u}>{new Date(u).toLocaleString()}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="panel">
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Active rules</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Next</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div>{s.name}</div>
                    <div className="muted" style={{ fontSize: "0.8rem" }}>
                      {s.cron
                        ? `cron ${s.cron}`
                        : s.intervalHours
                          ? `every ${s.intervalHours}h`
                          : "one-shot"}
                    </div>
                  </td>
                  <td className="muted">
                    {s.nextRunAt
                      ? new Date(s.nextRunAt).toLocaleString()
                      : "—"}
                  </td>
                  <td>
                    <StatusBadge status={s.isActive ? "ready" : "draft"} />
                  </td>
                  <td>
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={() => toggle(s)}
                    >
                      {s.isActive ? "Pause" : "Resume"}
                    </button>
                  </td>
                </tr>
              ))}
              {schedules.length === 0 && (
                <tr>
                  <td colSpan={4} className="muted">
                    No schedules yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
