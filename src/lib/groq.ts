import Groq from "groq-sdk";
import { env } from "@/lib/env";
import { log } from "@/lib/logger";

function client() {
  const key = env.groqApiKey();
  if (!key) throw new Error("GROQ_API_KEY is not set");
  return new Groq({ apiKey: key });
}

const MODEL = "llama-3.3-70b-versatile";

export async function chatJson<T>(
  system: string,
  user: string,
): Promise<T> {
  const groq = client();
  const completion = await groq.chat.completions.create({
    model: MODEL,
    temperature: 0.4,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  const text = completion.choices[0]?.message?.content ?? "{}";
  try {
    return JSON.parse(text) as T;
  } catch (e) {
    log.error("groq_json_parse_failed", { text });
    throw e;
  }
}

export async function generateCaption(input: {
  brandName: string;
  voicePrompt: string;
  offer: string;
  cta: string;
  brief: string;
}): Promise<{ caption: string; imagePrompt: string }> {
  return chatJson(
    `You are a social media copywriter for a single brand. Return JSON with keys "caption" and "imagePrompt".
Caption: Instagram-ready, brand voice, include CTA when natural, light hashtags (max 8), no misleading claims.
ImagePrompt: concise Flux-style marketing image prompt matching the post (no text overlays unless essential).`,
    JSON.stringify(input),
  );
}

export type TriageResult = {
  intent: "spam" | "support" | "lead" | "purchase_ready" | "unknown";
  isHotLead: boolean;
  score: number;
  summary: string;
  shouldAutoReply: boolean;
  reply: string | null;
  reason: string;
};

export async function triageMessage(input: {
  brandName: string;
  voicePrompt: string;
  offer: string;
  cta: string;
  customerMessage: string;
}): Promise<TriageResult> {
  return chatJson(
    `You are an inbox agent for one business. Classify Instagram comments/DMs.
Return JSON:
{
  "intent": "spam"|"support"|"lead"|"purchase_ready"|"unknown",
  "isHotLead": boolean,
  "score": 0-100,
  "summary": string,
  "shouldAutoReply": boolean,
  "reply": string|null,
  "reason": string
}

Hot lead / purchase_ready when: asks to buy/book/pay/invoice, shares budget+intent, requests demo/call with purchase language.
Auto-reply ALLOWED for: FAQ, pricing ranges already in brand kit, hours, links, spam dismissal, soft nurture.
NEVER auto-commit: discounts not in brand kit, legal claims, refunds, custom contracts, anything purchase_ready.
If purchase_ready or payment/legal: isHotLead=true, shouldAutoReply=false, reply=null.`,
    JSON.stringify(input),
  );
}

export async function draftReportSummary(input: {
  brandName: string;
  newLeads: number;
  hotLeads: number;
  published: number;
  failures: number;
  leadSnippets: string[];
}): Promise<{ subject: string; html: string; text: string }> {
  return chatJson(
    `Write a short owner lead digest email. Return JSON: subject, html, text. Keep it concise and factual.`,
    JSON.stringify(input),
  );
}
