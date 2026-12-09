// A day's Revised rows and what they add up to (ACT-64). Its minutes are its rows' added up, so they match the day's card. With Count my
// time on, the clock counts the revision by itself, the takes made in it included: what it counted besides its timers and takes is a row
// of its own, "Rest of the revision" (Majd's Dec 8 2026: takes of 3, 12 and 8 minutes under a Revised of 28, and 5 minutes with no row).
import type { TimedSitting } from '../../types/firestore';

/** A revision's take rows are named `take:<its id>` (lib/time/revising). */
const TAKE = 'take:';

const overlapMs = (a: { from: number; to: number }, b: { from: number; to: number }) => Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from));

/** Whether a take lay under a timer (at least half of it): its moments count once, in the timer's ("during the timer"). */
export function duringTimer(take: { from: number; to: number }, timers: readonly { from: number; to: number }[]): boolean {
  return timers.some((r) => overlapMs(take, r) * 2 >= take.to - take.from);
}

/**
 * The minutes of the revision no row shows: what the clock counted besides its timers and its takes. `minutes`: the revision's;
 * `shown`: whether a take's row shows (its record is on this phone). Each row counts as it reads, a timer its minutes and a take its
 * own, less a take during a timer (in the timer's). Nothing when there is no row to add it to, or nothing is left.
 */
export function restOfRevision(minutes: number | null | undefined, rows: readonly TimedSitting[], shown: (takeId: string) => boolean): number {
  if (minutes == null || minutes <= 0) return 0;
  const timers = rows.filter((x) => !x.id.startsWith(TAKE));
  const takes = rows.filter((x) => x.id.startsWith(TAKE) && shown(x.id.slice(TAKE.length)));
  if (timers.length === 0 && takes.length === 0) return 0;
  const counted = timers.reduce((n, x) => n + x.minutes, 0) + takes.filter((x) => !duringTimer(x, timers)).reduce((n, x) => n + x.minutes, 0);
  return Math.max(0, minutes - counted);
}
