import { Suspense } from "react";
import SettingsClient from "./settings-client";

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <SettingsClient />
    </Suspense>
  );
}
