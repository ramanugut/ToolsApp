export async function sendTelegramMessage(chatId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.warn("[telegram] TELEGRAM_BOT_TOKEN missing; skip send");
    return { ok: false as const, skipped: true };
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });

  const json = (await res.json()) as { ok: boolean; description?: string };
  if (!json.ok) {
    console.error("[telegram] send failed", json.description);
    return { ok: false as const, error: json.description };
  }
  return { ok: true as const };
}

export function hotLeadAlert(input: {
  brandName: string;
  handle?: string | null;
  message: string;
  score: number;
  summary: string;
}) {
  return [
    `🔥 Hot lead — ${input.brandName}`,
    `From: ${input.handle ?? "unknown"}`,
    `Score: ${input.score}`,
    `Summary: ${input.summary}`,
    `Message: ${input.message.slice(0, 500)}`,
  ].join("\n");
}

export function publishFailAlert(input: {
  brandName: string;
  postId: string;
  error: string;
}) {
  return [
    `⚠️ Publish failed — ${input.brandName}`,
    `Post: ${input.postId}`,
    `Error: ${input.error.slice(0, 400)}`,
  ].join("\n");
}
