// The memorizing streak (MEM-18): worked out from the days themselves each time, never kept. Pure.

import { nextIsoDay } from '../streak';
import type { Weekday } from './goal';
import { heldOn, type MemorizingKept } from './prefs';

export interface MemorizingStreak {
  /** Days marked in it. */
  days: number;
  longest: number;
  /** A day with nothing has passed, and today decides it. */
  waiting: boolean;
}

const weekday = (day: string): Weekday => new Date(`${day}T00:00:00Z`).getUTCDay() as Weekday;

/** A weekday off, as it was then. */
export const dayOff = (kept: MemorizingKept, day: string): boolean => heldOn(kept, day).rest.includes(weekday(day));

/** A day that can't count against them: off, or on a break, as it was then. */
export function excused(kept: MemorizingKept, day: string): boolean {
  return heldOn(kept, day).paused || dayOff(kept, day);
}

/**
 * A marked day adds one; a worked-on, off or break day keeps it; one other day waits, a second with only days off between ends it.
 * Today counts only for it. `kept`: with a break that a mark has ended already ended (prefs.sinceBack).
 */
export function memorizingStreak(marked: ReadonlySet<string>, worked: ReadonlySet<string>, kept: MemorizingKept, today: string): MemorizingStreak {
  let first: string | null = null;
  for (const day of marked) if (day <= today && (first == null || day < first)) first = day;
  if (first == null) return { days: 0, longest: 0, waiting: false };
  let days = 0;
  let longest = 0;
  let missed = 0;
  for (let day = first; day <= today; day = nextIsoDay(day)) {
    if (marked.has(day)) {
      days += 1;
      missed = 0;
      longest = Math.max(longest, days);
    } else if (worked.has(day)) missed = 0;
    else if (day !== today && !excused(kept, day)) {
      missed += 1;
      if (missed >= 2) days = 0;
    }
  }
  return { days, longest, waiting: days > 0 && missed === 1 && !marked.has(today) && !excused(kept, today) };
}
