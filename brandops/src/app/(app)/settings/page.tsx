"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { api } from "@/lib/client-api";
import { StatusBadge } from "@/components/StatusBadge";

function SettingsInner() {
  const params = useSearchParams();
  const [brand, setBrand] = useState({
    name: "",
    voicePrompt: "",
    offer: "",
    cta: "",
    logoUrl: "",
    timezone: "UTC",
  });
  const [telegramChatId, setTelegramChatId] = useState("");
  const [reportEmail, setReportEmail] = useState("");
  const [reportCadence, setReportCadence] = useState<
    "daily" | "every_2_days" | "weekly"
  >("daily");
  const [social, setSocial] = useState<
    Array<{ platform: string; status: string; igUserId?: string | null }>
  >([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const meta = params.get("meta");
    if (meta === "connected") setMsg("Instagram connected.");
    if (meta === "error")
      setError(`Meta connect failed: ${params.get("reason") || "unknown"}`);
  }, [params]);

  useEffect(() => {
    void (async () => {
      try {
        const b = await api<{ brand: typeof brand | null }>("/api/brand");
        if (b.brand) setBrand({ ...brand, ...b.brand, logoUrl: b.brand.logoUrl || "" });
        const n = await api<{
          settings: {
            telegramChatId: string | null;
            reportEmail: string | null;
            reportCadence: "daily" | "every_2_days" | "weekly";
          } | null;
          social: typeof social;
        }>("/api/settings/notifications");
        if (n.settings) {
          setTelegramChatId(n.settings.telegramChatId || "");
          setReportEmail(n.settings.reportEmail || "");
          setReportCadence(n.settings.reportCadence);
        }
        setSocial(n.social || []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveBrand() {
    setError(null);
    await api("/api/brand", {
      method: "POST",
      body: JSON.stringify(brand),
    });
    setMsg("Brand kit saved");
  }

  async function saveNotifications() {
    setError(null);
    await api("/api/settings/notifications", {
      method: "POST",
      body: JSON.stringify({
        telegramChatId,
        reportEmail,
        reportCadence,
      }),
    });
    setMsg("Notification settings saved");
  }

  async function triggerReport() {
    await api("/api/cron/tick", { method: "POST" });
    setMsg("Tick emitted (reports due will send via Inngest)");
  }

  return (
    <div>
      <h1 className="page-title">Settings</h1>
      <p className="page-sub">Brand, Meta, Telegram, report cadence.</p>
      {msg && <p className="muted">{msg}</p>}
      {error && <p style={{ color: "var(--danger)" }}>{error}</p>}

      <div style={{ display: "grid", gap: "1rem" }}>
        <div className="panel">
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Brand kit</h2>
          <div className="field">
            <label>Name</label>
            <input
              value={brand.name}
              onChange={(e) => setBrand({ ...brand, name: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Voice prompt</label>
            <textarea
              value={brand.voicePrompt}
              onChange={(e) =>
                setBrand({ ...brand, voicePrompt: e.target.value })
              }
            />
          </div>
          <div className="field">
            <label>Offer</label>
            <textarea
              value={brand.offer}
              onChange={(e) => setBrand({ ...brand, offer: e.target.value })}
            />
          </div>
          <div className="field">
            <label>CTA</label>
            <input
              value={brand.cta}
              onChange={(e) => setBrand({ ...brand, cta: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Logo URL (optional)</label>
            <input
              value={brand.logoUrl}
              onChange={(e) => setBrand({ ...brand, logoUrl: e.target.value })}
            />
          </div>
          <button className="btn btn-primary" type="button" onClick={saveBrand}>
            Save brand
          </button>
        </div>

        <div className="panel">
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Instagram / Meta</h2>
          {social.length === 0 ? (
            <p className="muted">Not connected.</p>
          ) : (
            <ul>
              {social.map((s, i) => (
                <li key={i}>
                  {s.platform} <StatusBadge status={s.status} />{" "}
                  {s.igUserId && (
                    <span className="muted">IG {s.igUserId}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <a className="btn btn-primary" href="/api/meta/oauth/start">
            Connect Instagram
          </a>
        </div>

        <div className="panel">
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Notifications</h2>
          <div className="field">
            <label>Telegram chat ID</label>
            <input
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              placeholder="e.g. 123456789"
            />
          </div>
          <div className="field">
            <label>Report email</label>
            <input
              type="email"
              value={reportEmail}
              onChange={(e) => setReportEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Report cadence</label>
            <select
              value={reportCadence}
              onChange={(e) =>
                setReportCadence(
                  e.target.value as "daily" | "every_2_days" | "weekly",
                )
              }
            >
              <option value="daily">Daily</option>
              <option value="every_2_days">Every 2 days</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              className="btn btn-primary"
              type="button"
              onClick={saveNotifications}
            >
              Save notifications
            </button>
            <button
              className="btn btn-secondary"
              type="button"
              onClick={triggerReport}
            >
              Wake cron tick
            </button>
            <button
              className="btn btn-secondary"
              type="button"
              onClick={async () => {
                await api("/api/dev/simulate-inbox", {
                  method: "POST",
                  body: JSON.stringify({
                    body: "Hi, what are your business hours?",
                    customerHandle: "faq_tester",
                  }),
                });
                setMsg("Simulated FAQ inbox message (check Inbox)");
              }}
            >
              Simulate FAQ comment
            </button>
            <button
              className="btn btn-secondary"
              type="button"
              onClick={async () => {
                await api("/api/dev/simulate-inbox", {
                  method: "POST",
                  body: JSON.stringify({
                    body: "I want to buy today — can you send an invoice for R5000?",
                    customerHandle: "hot_lead_tester",
                  }),
                });
                setMsg("Simulated hot lead (Telegram should ping)");
              }}
            >
              Simulate hot lead
            </button>
            <button
              className="btn btn-secondary"
              type="button"
              onClick={async () => {
                await api("/api/dev/send-report", { method: "POST", body: "{}" });
                setMsg("Report job queued");
              }}
            >
              Send report now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsInner />
    </Suspense>
  );
}
