"use client";

import { FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, PageHeader, StatusBadge } from "@/components/ui";
import { api } from "@/lib/client";

export default function SettingsClient() {
  const params = useSearchParams();
  const [error, setError] = useState(params.get("meta_error") ?? "");
  const [ok, setOk] = useState(params.get("meta") === "connected");
  const [loading, setLoading] = useState(false);

  const [name, setName] = useState("");
  const [voicePrompt, setVoicePrompt] = useState("");
  const [offer, setOffer] = useState("");
  const [cta, setCta] = useState("");
  const [timezone, setTimezone] = useState("UTC");

  const [telegramChatId, setTelegramChatId] = useState("");
  const [reportEmail, setReportEmail] = useState("");
  const [reportCadence, setReportCadence] = useState<
    "daily" | "every_2_days" | "weekly"
  >("daily");
  const [notifyOnPublishFail, setNotifyOnPublishFail] = useState(true);

  const [accounts, setAccounts] = useState<
    Array<{
      platform: string;
      igUserId: string | null;
      status: string;
      tokenExpiresAt: string | null;
    }>
  >([]);

  useEffect(() => {
    Promise.all([
      api<{ brand: {
        name: string;
        voicePrompt: string;
        offer: string;
        cta: string;
        timezone: string;
      } | null }>("/api/brand"),
      api<{ settings: {
        telegramChatId: string | null;
        reportEmail: string | null;
        reportCadence: "daily" | "every_2_days" | "weekly";
        notifyOnPublishFail: boolean;
      } | null }>("/api/settings/notifications"),
      api<{ accounts: typeof accounts }>("/api/social"),
    ])
      .then(([brandRes, settingsRes, socialRes]) => {
        if (brandRes.brand) {
          setName(brandRes.brand.name);
          setVoicePrompt(brandRes.brand.voicePrompt);
          setOffer(brandRes.brand.offer);
          setCta(brandRes.brand.cta);
          setTimezone(brandRes.brand.timezone);
        }
        if (settingsRes.settings) {
          setTelegramChatId(settingsRes.settings.telegramChatId ?? "");
          setReportEmail(settingsRes.settings.reportEmail ?? "");
          setReportCadence(settingsRes.settings.reportCadence);
          setNotifyOnPublishFail(settingsRes.settings.notifyOnPublishFail);
        }
        setAccounts(socialRes.accounts);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function saveBrand(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setOk(false);
    try {
      await api("/api/brand", {
        method: "POST",
        body: JSON.stringify({ name, voicePrompt, offer, cta, timezone }),
      });
      setOk(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  async function saveNotifications(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setOk(false);
    try {
      await api("/api/settings/notifications", {
        method: "POST",
        body: JSON.stringify({
          telegramChatId: telegramChatId || null,
          reportEmail: reportEmail || null,
          reportCadence,
          notifyOnPublishFail,
        }),
      });
      setOk(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  async function triggerReport() {
    setLoading(true);
    setError("");
    try {
      await api("/api/reports/send", { method: "POST", body: "{}" });
      setOk(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Brand kit, Instagram connect, Telegram, report cadence."
      />
      {error ? <p className="error">{error}</p> : null}
      {ok ? <p className="muted">Saved.</p> : null}

      <div className="stack">
        <div className="panel">
          <h2 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>Brand</h2>
          <form className="form" onSubmit={saveBrand}>
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <label>
              Voice prompt
              <textarea
                value={voicePrompt}
                onChange={(e) => setVoicePrompt(e.target.value)}
              />
            </label>
            <label>
              Offer
              <textarea value={offer} onChange={(e) => setOffer(e.target.value)} />
            </label>
            <label>
              CTA
              <input value={cta} onChange={(e) => setCta(e.target.value)} />
            </label>
            <label>
              Timezone
              <input value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            </label>
            <Button type="submit" disabled={loading}>
              Save brand
            </Button>
          </form>
        </div>

        <div className="panel stack">
          <h2 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>
            Instagram
          </h2>
          {accounts.length === 0 ? (
            <p className="muted">No social accounts connected.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Platform</th>
                  <th>IG user</th>
                  <th>Status</th>
                  <th>Token expires</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a, i) => (
                  <tr key={i}>
                    <td>{a.platform}</td>
                    <td>{a.igUserId ?? "—"}</td>
                    <td>
                      <StatusBadge status={a.status === "connected" ? "published" : "failed"} />
                    </td>
                    <td className="muted">
                      {a.tokenExpiresAt
                        ? new Date(a.tokenExpiresAt).toLocaleString()
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <a className="btn btn-primary" href="/api/meta/oauth/start" style={{ width: "fit-content" }}>
            Connect / reconnect Instagram
          </a>
        </div>

        <div className="panel">
          <h2 style={{ marginTop: 0, fontFamily: "var(--font-display)" }}>
            Notifications
          </h2>
          <form className="form" onSubmit={saveNotifications}>
            <label>
              Telegram chat ID
              <input
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
              />
            </label>
            <label>
              Report email
              <input
                type="email"
                value={reportEmail}
                onChange={(e) => setReportEmail(e.target.value)}
              />
            </label>
            <label>
              Cadence
              <select
                value={reportCadence}
                onChange={(e) =>
                  setReportCadence(e.target.value as typeof reportCadence)
                }
              >
                <option value="daily">Daily</option>
                <option value="every_2_days">Every 2 days</option>
                <option value="weekly">Weekly</option>
              </select>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={notifyOnPublishFail}
                onChange={(e) => setNotifyOnPublishFail(e.target.checked)}
              />
              Telegram on publish failure
            </label>
            <div className="row-actions">
              <Button type="submit" disabled={loading}>
                Save notifications
              </Button>
              <Button type="button" variant="secondary" disabled={loading} onClick={triggerReport}>
                Send report now
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
