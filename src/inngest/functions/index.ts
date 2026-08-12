import { agentTriageReply } from "./agent-triage";
import { inboxIngest } from "./inbox-ingest";
import { postGenerate } from "./post-generate";
import { postPublish } from "./post-publish";
import { reportSend } from "./report-send";
import { scheduleTick } from "./schedule-tick";

export const functions = [
  scheduleTick,
  postGenerate,
  postPublish,
  inboxIngest,
  agentTriageReply,
  reportSend,
];
