import { Resend } from "resend";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";

export async function sendReportEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<boolean> {
  const key = env.resendApiKey();
  if (!key) {
    log.warn("resend_skipped_no_key");
    return false;
  }
  const resend = new Resend(key);
  const { error } = await resend.emails.send({
    from: env.reportFromEmail(),
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });
  if (error) {
    log.error("resend_failed", { error: String(error) });
    return false;
  }
  return true;
}
