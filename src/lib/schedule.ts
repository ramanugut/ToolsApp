/** Advance next_run_at for DB-driven schedules (never long Inngest sleeps). */

export function computeNextRunAt(input: {
  from: Date;
  cronExpr?: string | null;
  intervalHours?: number | null;
  runAt?: Date | null;
}): Date | null {
  // One-shot
  if (input.runAt && !input.cronExpr && !input.intervalHours) {
    return null; // completed
  }

  if (input.intervalHours && input.intervalHours > 0) {
    return new Date(input.from.getTime() + input.intervalHours * 60 * 60 * 1000);
  }

  if (input.cronExpr) {
    return nextFromSimpleCron(input.cronExpr, input.from);
  }

  return null;
}

// Supports a small cron subset used in v1:
// - "0 9 * * *" daily at 09:00 UTC
// - "0 9 * * 1" weekly Monday 09:00 UTC
// - star-slash-N hour forms for every N hours
export function nextFromSimpleCron(expr: string, from: Date): Date | null {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [minutePart, hourPart, , , dowPart] = parts;
  const minute = Number(minutePart);
  if (Number.isNaN(minute)) return null;

  const cursor = new Date(from.getTime() + 60_000);
  cursor.setUTCSeconds(0, 0);

  // every N hours via star-slash-N in the hour field
  const everyHours = hourPart.match(/^\*\/(\d+)$/);
  if (everyHours) {
    const n = Number(everyHours[1]);
    if (n <= 0) return null;
    const next = new Date(cursor);
    next.setUTCMinutes(minute, 0, 0);
    while (next <= from || next.getUTCHours() % n !== 0) {
      next.setUTCHours(next.getUTCHours() + 1);
    }
    return next;
  }

  const hour = Number(hourPart);
  if (Number.isNaN(hour)) return null;

  for (let i = 0; i < 370; i++) {
    const candidate = new Date(cursor);
    candidate.setUTCDate(cursor.getUTCDate() + i);
    candidate.setUTCHours(hour, minute, 0, 0);
    if (candidate <= from) continue;
    if (dowPart !== "*") {
      const want = Number(dowPart);
      if (candidate.getUTCDay() !== want) continue;
    }
    return candidate;
  }
  return null;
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
