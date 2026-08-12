import assert from "node:assert/strict";
import { cadenceDue, computeNextRunAt, nextFromSimpleCron } from "./schedule";

const from = new Date("2026-08-12T10:00:00.000Z");

{
  const next = computeNextRunAt({ from, intervalHours: 24 });
  assert.equal(next?.toISOString(), "2026-08-13T10:00:00.000Z");
}

{
  const next = nextFromSimpleCron("0 9 * * *", from);
  assert.equal(next?.toISOString(), "2026-08-13T09:00:00.000Z");
}

{
  assert.equal(cadenceDue("daily", null), true);
  assert.equal(
    cadenceDue("daily", new Date(Date.now() - 25 * 60 * 60 * 1000)),
    true,
  );
  assert.equal(
    cadenceDue("daily", new Date(Date.now() - 2 * 60 * 60 * 1000)),
    false,
  );
}

console.log("schedule.test.ts OK");
