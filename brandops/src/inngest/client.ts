import { Inngest } from "inngest";

export const inngest = new Inngest({
  id: "brandops",
  name: "BrandOps",
});

export type BrandOpsEvents = {
  "schedule/tick": { data: Record<string, never> };
  "post/generate": { data: { postId: string } };
  "post/publish": { data: { postId: string } };
  "inbox/ingest": {
    data: {
      brandId: string;
      platform: "instagram" | "facebook";
      externalThreadId: string;
      externalMessageId?: string;
      customerName?: string;
      customerHandle?: string;
      body: string;
      kind?: "comment" | "dm";
    };
  };
  "agent/triage_reply": { data: { messageId: string } };
  "report/send": { data: { brandId?: string } };
};
