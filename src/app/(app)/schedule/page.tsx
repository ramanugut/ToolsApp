"use client";

import { FormEvent, useEffect, useState } from "react";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import { api } from "@/lib/client";

type Schedule = {
  id: string;
  name: string;
  briefTemplate: string;
  cronExpr: string | null;
  intervalHours: number | null;
  nextRunAt: string | null;
  lastRunAt: string | null;
  isActive: boolean;
};

export default function SchedulePage() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [error, setError] = useState("");
  const [name, setName] = useState("Daily tip");
  const [briefTemplate, setBriefTemplate] = useState("");
  const [intervalHours, setIntervalHours] = useState(24);
  const [loading, setLoading] = useState(false);

  async function load() {
    const data = await api<{ schedules: Schedule[] }>("/api/schedules");
    setSchedules(data.schedules);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api("/api/schedules", {
        method: "POST",
        body: JSON.stringify({
          name,
          briefTemplate,
          intervalHours: Number(intervalHours),
        }),
      });
      setBriefTemplate("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  async function toggle(s: Schedule) {
    await api("/api/schedules", {
      method: "PATCH",
      body: JSON.stringify({ id: s.id, isActive: !s.isActive }),
    });
    await load();
  }

  return (
    <div>
      <PageHeader
        title="Schedule"
        description="DB-driven autopilot. Content is generated just-in-time at run time."
      />
      {error ? <p className="error">{error}</p> : null}

      <div className="stack">
        <div className="panel">
          <h2 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>
            New recurring schedule
          </h2>
          <form className="form" onSubmit={onSubmit}>
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <label>
              Brief template
              <textarea
                required
                value={briefTemplate}
                onChange={(e) => setBriefTemplate(e.target.value)}
                placeholder="Share a customer win related to our core offer…"
              />
            </label>
            <label>
              Interval (hours)
              <input
                type="number"
                min={1}
                max={720}
                value={intervalHours}
                onChange={(e) => setIntervalHours(Number(e.target.value))}
              />
            </label>
            <Button type="submit" disabled={loading}>
              Create schedule
            </Button>
          </form>
        </div>

        <div className="panel">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Next run</th>
                <th>Active</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div>{s.name}</div>
                    <div className="muted" style={{ fontSize: "0.85rem" }}>
                      {s.briefTemplate.slice(0, 80)}
                      {s.intervalHours ? ` · every ${s.intervalHours}h` : ""}
                      {s.cronExpr ? ` · cron ${s.cronExpr}` : ""}
                    </div>
                  </td>
                  <td className="muted">
                    {s.nextRunAt ? new Date(s.nextRunAt).toLocaleString() : "—"}
                  </td>
                  <td>
                    <StatusBadge status={s.isActive ? "ready" : "closed"} />
                  </td>
                  <td>
                    <Button variant="secondary" onClick={() => toggle(s)}>
                      {s.isActive ? "Pause" : "Resume"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {schedules.length === 0 ? <p className="muted">No schedules yet.</p> : null}
        </div>
      </div>
    </div>
  );
}
