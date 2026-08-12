import assert from "node:assert/strict";
import { computeNextRunAt, nextFromCron, cadenceDue } from "./schedule-utils";

const after = new Date("2026-08-12T08:00:00.000Z");
const next = nextFromCron("0 9 * * *", after);
assert.equal(next.toISOString(), "2026-08-12T09:00:00.000Z");

const advanced = computeNextRunAt({
  runAt: null,
  cron: null,
  intervalHours: 24,
  nextRunAt: new Date("2026-08-12T09:00:00.000Z"),
  lastRunAt: null,
});
assert.ok(advanced);
assert.equal(advanced!.toISOString(), "2026-08-13T09:00:00.000Z");

assert.equal(cadenceDue("daily", null), true);
assert.equal(
  cadenceDue("daily", new Date(Date.now() - 25 * 60 * 60 * 1000)),
  true,
);
assert.equal(cadenceDue("daily", new Date()), false);

console.log("schedule-utils.test.ts OK");
