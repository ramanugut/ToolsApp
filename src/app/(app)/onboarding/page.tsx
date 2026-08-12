"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, PageHeader } from "@/components/ui";
import { api } from "@/lib/client";

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [name, setName] = useState("");
  const [voicePrompt, setVoicePrompt] = useState("");
  const [offer, setOffer] = useState("");
  const [cta, setCta] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [reportEmail, setReportEmail] = useState("");
  const [cadence, setCadence] = useState<"daily" | "every_2_days" | "weekly">(
    "daily",
  );

  async function saveBrand(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api("/api/brand", {
        method: "POST",
        body: JSON.stringify({ name, voicePrompt, offer, cta }),
      });
      setStep(1);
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
    try {
      await api("/api/settings/notifications", {
        method: "POST",
        body: JSON.stringify({
          telegramChatId: telegramChatId || null,
          reportEmail: reportEmail || null,
          reportCadence: cadence,
        }),
      });
      await api("/api/brand", {
        method: "POST",
        body: JSON.stringify({
          name,
          voicePrompt,
          offer,
          cta,
          onboardingComplete: true,
        }),
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Onboarding"
        description="Brand kit → Instagram → Telegram → report email."
      />
      <div className="wizard-steps">
        {["Brand kit", "Instagram", "Alerts & reports"].map((label, i) => (
          <span key={label} className={i === step ? "active" : ""}>
            {i + 1}. {label}
          </span>
        ))}
      </div>

      {error ? <p className="error">{error}</p> : null}

      {step === 0 ? (
        <div className="panel">
          <form className="form" onSubmit={saveBrand}>
            <label>
              Brand name
              <input required value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              Voice prompt
              <textarea
                required
                value={voicePrompt}
                onChange={(e) => setVoicePrompt(e.target.value)}
                placeholder="Friendly expert. Short sentences. No hype."
              />
            </label>
            <label>
              Offer
              <textarea
                value={offer}
                onChange={(e) => setOffer(e.target.value)}
                placeholder="What you sell and typical pricing range"
              />
            </label>
            <label>
              CTA
              <input
                value={cta}
                onChange={(e) => setCta(e.target.value)}
                placeholder="Book a call / DM us / Visit link"
              />
            </label>
            <Button type="submit" disabled={loading}>
              Continue
            </Button>
          </form>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="panel stack">
          <p className="muted">
            Connect an Instagram professional account linked to a Facebook Page.
            You can also do this later in Settings.
          </p>
          <div className="row-actions">
            <a className="btn btn-primary" href="/api/meta/oauth/start">
              Connect Instagram
            </a>
            <Button variant="secondary" onClick={() => setStep(2)}>
              Skip for now
            </Button>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="panel">
          <form className="form" onSubmit={saveNotifications}>
            <label>
              Telegram chat ID
              <input
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder="e.g. 123456789"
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
              Report cadence
              <select
                value={cadence}
                onChange={(e) =>
                  setCadence(e.target.value as typeof cadence)
                }
              >
                <option value="daily">Daily</option>
                <option value="every_2_days">Every 2 days</option>
                <option value="weekly">Weekly</option>
              </select>
            </label>
            <Button type="submit" disabled={loading}>
              Finish setup
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
