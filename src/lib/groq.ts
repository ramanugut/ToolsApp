import Groq from "groq-sdk";

function client() {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY is not set");
  return new Groq({ apiKey: key });
}

const MODEL = "llama-3.3-70b-versatile";

export async function groqChat(
  system: string,
  user: string,
  opts?: { json?: boolean; temperature?: number },
): Promise<string> {
  const groq = client();
  const completion = await groq.chat.completions.create({
    model: MODEL,
    temperature: opts?.temperature ?? 0.7,
    response_format: opts?.json ? { type: "json_object" } : undefined,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  return completion.choices[0]?.message?.content?.trim() ?? "";
}

export async function generateCaption(input: {
  brandName: string;
  voicePrompt: string;
  offer: string;
  cta: string;
  brief: string;
}): Promise<{ caption: string; imagePrompt: string }> {
  const system = `You are a social media copywriter for Instagram.
Write in the brand voice. Include a clear CTA. Keep caption under 2200 chars.
Return JSON: {"caption":"...","imagePrompt":"detailed Flux image prompt, no text overlays"}`;

  const user = `Brand: ${input.brandName}
Voice: ${input.voicePrompt}
Offer: ${input.offer}
CTA: ${input.cta}
Brief: ${input.brief}`;

  const raw = await groqChat(system, user, { json: true, temperature: 0.8 });
  try {
    const parsed = JSON.parse(raw) as { caption?: string; imagePrompt?: string };
    return {
      caption: parsed.caption?.trim() || raw,
      imagePrompt:
        parsed.imagePrompt?.trim() ||
        `Professional marketing photo for ${input.brandName}: ${input.brief}`,
    };
  } catch {
    return {
      caption: raw,
      imagePrompt: `Professional marketing photo for ${input.brandName}: ${input.brief}`,
    };
  }
}

export type TriageResult = {
  intent: "spam" | "support" | "lead" | "purchase_ready" | "unknown";
  isHotLead: boolean;
  score: number;
  summary: string;
  autoReply: string | null;
  reason: string;
};

export async function triageMessage(input: {
  brandName: string;
  voicePrompt: string;
  offer: string;
  cta: string;
  message: string;
  customerHandle?: string | null;
}): Promise<TriageResult> {
  const system = `You are an Instagram inbox agent for one brand.
Classify intent and decide whether to auto-reply.

Auto-reply ALLOWED for: FAQ, pricing ranges already in brand kit, hours, links, spam dismissal, soft nurture.
NEVER auto-commit: discounts not in brand kit, legal claims, refunds, custom contracts, purchase_ready.

Hot lead (isHotLead=true) when customer asks to buy/book/pay/invoice, shares budget+intent, or requests demo/call with purchase language.
For hot leads: autoReply MUST be null; escalate to human.

Return JSON:
{"intent":"spam|support|lead|purchase_ready|unknown","isHotLead":bool,"score":0-100,"summary":"...","autoReply":string|null,"reason":"..."}`;

  const user = `Brand: ${input.brandName}
Voice: ${input.voicePrompt}
Offer: ${input.offer}
CTA: ${input.cta}
From: ${input.customerHandle ?? "unknown"}
Message: ${input.message}`;

  const raw = await groqChat(system, user, { json: true, temperature: 0.2 });
  try {
    const parsed = JSON.parse(raw) as TriageResult;
    if (parsed.isHotLead || parsed.intent === "purchase_ready") {
      parsed.isHotLead = true;
      parsed.autoReply = null;
      parsed.intent = "purchase_ready";
      parsed.score = Math.max(parsed.score ?? 0, 80);
    }
    return parsed;
  } catch {
    return {
      intent: "unknown",
      isHotLead: false,
      score: 0,
      summary: "Failed to parse triage",
      autoReply: null,
      reason: "parse_error",
    };
  }
}

export async function draftReportSummary(stats: {
  newLeads: number;
  hotLeads: number;
  published: number;
  failed: number;
  notes?: string;
}): Promise<string> {
  const system =
    "Write a short owner email digest (plain text, under 250 words) for a marketing autopilot.";
  const user = JSON.stringify(stats);
  return groqChat(system, user, { temperature: 0.4 });
}
