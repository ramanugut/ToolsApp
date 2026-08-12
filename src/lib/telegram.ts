import { env } from "@/lib/env";
import { log } from "@/lib/logger";

export async function sendTelegramMessage(
  chatId: string,
  text: string,
): Promise<boolean> {
  const token = env.telegramBotToken();
  if (!token) {
    log.warn("telegram_skipped_no_token");
    return false;
  }
  const res = await fetch(
    `https://api.telegram.org/bot${token}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
    },
  );
  if (!res.ok) {
    log.error("telegram_send_failed", { status: res.status });
    return false;
  }
  return true;
}

export function formatHotLeadAlert(input: {
  brandName: string;
  customer: string;
  message: string;
  summary: string;
}) {
  return `🔥 Hot lead — ${input.brandName}
From: ${input.customer}
Summary: ${input.summary}
Message: ${input.message.slice(0, 500)}
Action: Reply in BrandOps Inbox (pending human).`;
}

export function formatPublishFailAlert(input: {
  brandName: string;
  postId: string;
  error: string;
}) {
  return `⚠️ Publish failed — ${input.brandName}
Post: ${input.postId}
Error: ${input.error.slice(0, 400)}
Retry from Posts in BrandOps.`;
}
