"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client-api";

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [brand, setBrand] = useState({
    name: "",
    voicePrompt: "Friendly, clear, and confident. No hype.",
    offer: "",
    cta: "DM us to get started",
    timezone: "UTC",
  });
  const [telegramChatId, setTelegramChatId] = useState("");
  const [reportEmail, setReportEmail] = useState("");

  async function saveBrand() {
    setError(null);
    try {
      await api("/api/brand", {
        method: "POST",
        body: JSON.stringify(brand),
      });
      setStep(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  async function saveNotifyAndFinish() {
    setError(null);
    try {
      await api("/api/settings/notifications", {
        method: "POST",
        body: JSON.stringify({
          telegramChatId,
          reportEmail,
          reportCadence: "daily",
        }),
      });
      await api("/api/brand", {
        method: "POST",
        body: JSON.stringify({ ...brand, onboardingComplete: true }),
      });
      router.push("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "1.5rem",
      }}
    >
      <div className="panel" style={{ width: "100%", maxWidth: 560 }}>
        <h1 className="page-title">BrandOps setup</h1>
        <p className="page-sub">
          Step {step + 1} of 3 — brand kit → Instagram → alerts
        </p>
        {error && <p style={{ color: "var(--danger)" }}>{error}</p>}

        {step === 0 && (
          <>
            <div className="field">
              <label>Brand name</label>
              <input
                value={brand.name}
                onChange={(e) => setBrand({ ...brand, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Voice</label>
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
            <button
              className="btn btn-primary"
              type="button"
              disabled={!brand.name.trim()}
              onClick={saveBrand}
            >
              Continue
            </button>
          </>
        )}

        {step === 1 && (
          <>
            <p>
              Connect your Instagram professional account linked to a Facebook
              Page. Development mode works for your own assets.
            </p>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <a className="btn btn-primary" href="/api/meta/oauth/start">
                Connect Instagram
              </a>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => setStep(2)}
              >
                Skip for now
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="field">
              <label>Telegram chat ID</label>
              <input
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder="Message your bot, then read getUpdates"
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
            <button
              className="btn btn-primary"
              type="button"
              onClick={saveNotifyAndFinish}
            >
              Finish
            </button>
          </>
        )}
      </div>
    </main>
  );
}
