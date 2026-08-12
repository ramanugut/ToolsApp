import { scheduleTick } from "./schedule-tick";
import { postGenerate } from "./post-generate";
import { postPublish } from "./post-publish";
import { inboxIngest } from "./inbox-ingest";
import { agentTriageReply } from "./agent-triage";
import { reportSend } from "./report-send";

export const functions = [
  scheduleTick,
  postGenerate,
  postPublish,
  inboxIngest,
  agentTriageReply,
  reportSend,
];
