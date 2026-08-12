import { addHours, addDays } from "date-fns";

/**
 * Advance next_run_at for a schedule.
 * Supports interval_hours, simple 5-field cron (min hour dom mon dow), or one-shot run_at.
 */
export function computeNextRunAt(schedule: {
  runAt: Date | null;
  cron: string | null;
  intervalHours: number | null;
  nextRunAt: Date | null;
  lastRunAt: Date | null;
}): Date | null {
  const from = schedule.nextRunAt ?? new Date();

  if (schedule.intervalHours && schedule.intervalHours > 0) {
    return addHours(from, schedule.intervalHours);
  }

  if (schedule.cron) {
    return nextFromCron(schedule.cron, addHours(from, 0.01));
  }

  // One-shot: no further runs
  if (schedule.runAt) {
    return null;
  }

  // Default daily
  return addDays(from, 1);
}

/** Minimal cron parser: "m h * * *" or "m h * * d" (0-6 Sun-Sat) */
export function nextFromCron(expr: string, after: Date): Date {
  const parts = expr.trim().split(/\s+/);
  if (parts.length < 5) {
    return addDays(after, 1);
  }
  const [minS, hourS, , , dowS] = parts;
  const minute = minS === "*" ? 0 : parseInt(minS, 10);
  const hour = hourS === "*" ? after.getUTCHours() : parseInt(hourS, 10);
  const dow = dowS === "*" ? null : parseInt(dowS, 10);

  let candidate = new Date(after);
  candidate.setUTCSeconds(0, 0);
  candidate.setUTCMinutes(minute);
  candidate.setUTCHours(hour);

  for (let i = 0; i < 370; i++) {
    if (candidate > after && (dow === null || candidate.getUTCDay() === dow)) {
      return candidate;
    }
    candidate = addDays(candidate, 1);
    candidate.setUTCMinutes(minute);
    candidate.setUTCHours(hour);
  }
  return addDays(after, 1);
}

export function cadenceDue(
  cadence: "daily" | "every_2_days" | "weekly",
  lastReportAt: Date | null,
  now = new Date(),
): boolean {
  if (!lastReportAt) return true;
  const ms = now.getTime() - lastReportAt.getTime();
  const day = 24 * 60 * 60 * 1000;
  if (cadence === "daily") return ms >= day;
  if (cadence === "every_2_days") return ms >= 2 * day;
  return ms >= 7 * day;
}
