/** Timezone-aware day boundaries without extra dependencies. */

/** Offset (ms) of `timeZone` from UTC at instant `date`. */
export function tzOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** "2026-12-25" in `timeZone` -> UTC instant of local midnight. */
export function zonedDayStart(day: string, timeZone: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new RangeError("Expected YYYY-MM-DD");
  const [y, m, d] = day.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d));
  const off = tzOffsetMs(guess, timeZone);
  const first = new Date(guess.getTime() - off);
  // Re-check (handles DST transitions where the offset differs at local midnight).
  const off2 = tzOffsetMs(first, timeZone);
  return off2 === off ? first : new Date(guess.getTime() - off2);
}

/** Today's date ("YYYY-MM-DD") in `timeZone`. */
export function zonedToday(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/** Inclusive [from, to] local days -> half-open UTC [start, end). Max 366 days. */
export function dayRange(from: string, to: string, timeZone: string): { start: Date; end: Date } {
  const start = zonedDayStart(from, timeZone);
  const end = zonedDayStart(addDays(to, 1), timeZone);
  if (end <= start) throw new RangeError("'to' must be on or after 'from'");
  if (end.getTime() - start.getTime() > 367 * 864e5) throw new RangeError("Range too long (max 1 year)");
  return { start, end };
}
