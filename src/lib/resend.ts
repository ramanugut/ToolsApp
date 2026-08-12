import { Resend } from "resend";

export async function sendReportEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.REPORT_FROM_EMAIL;
  if (!key || !from) {
    console.warn("[resend] missing RESEND_API_KEY or REPORT_FROM_EMAIL");
    return { ok: false as const, skipped: true };
  }

  const resend = new Resend(key);
  const { data, error } = await resend.emails.send({
    from,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });

  if (error) {
    console.error("[resend] send failed", error);
    return { ok: false as const, error: error.message };
  }
  return { ok: true as const, id: data?.id };
}

export function reportHtml(input: {
  brandName: string;
  newLeads: number;
  hotLeads: number;
  published: number;
  failed: number;
  narrative: string;
}) {
  return `<!doctype html>
<html><body style="font-family:system-ui,sans-serif;color:#0f172a">
  <h1 style="font-size:20px">BrandOps lead digest — ${escapeHtml(input.brandName)}</h1>
  <ul>
    <li>New leads: <strong>${input.newLeads}</strong></li>
    <li>Hot leads: <strong>${input.hotLeads}</strong></li>
    <li>Posts published: <strong>${input.published}</strong></li>
    <li>Publish failures: <strong>${input.failed}</strong></li>
  </ul>
  <p>${escapeHtml(input.narrative).replace(/\n/g, "<br/>")}</p>
</body></html>`;
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
