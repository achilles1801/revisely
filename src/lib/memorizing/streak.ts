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

/** Days in a row: the first and the last marked, and how many were. */
export interface StreakRun {
  from: string;
  to: string;
  days: number;
}

/** Every streak there was, oldest first; `missed`: the days with nothing since the last, as they count. */
function runsOf(marked: ReadonlySet<string>, worked: ReadonlySet<string>, kept: MemorizingKept, today: string): { runs: StreakRun[]; on: boolean; missed: number } {
  let first: string | null = null;
  for (const day of marked) if (day <= today && (first == null || day < first)) first = day;
  const runs: StreakRun[] = [];
  if (first == null) return { runs, on: false, missed: 0 };
  let on = false;
  let missed = 0;
  for (let day = first; day <= today; day = nextIsoDay(day)) {
    if (marked.has(day)) {
      const last = runs[runs.length - 1];
      if (on && last) {
        last.days += 1;
        last.to = day;
      } else runs.push({ from: day, to: day, days: 1 });
      on = true;
      missed = 0;
    } else if (worked.has(day)) missed = 0;
    else if (day !== today && !excused(kept, day)) {
      missed += 1;
      if (missed >= 2) on = false;
    }
  }
  return { runs, on, missed };
}

/**
 * A marked day adds one; a worked-on, off or break day keeps it; one other day waits, a second with only days off between ends it.
 * Today counts only for it. `kept`: with a break that a mark has ended already ended (prefs.sinceBack).
 */
export function memorizingStreak(marked: ReadonlySet<string>, worked: ReadonlySet<string>, kept: MemorizingKept, today: string): MemorizingStreak {
  const { runs, on, missed } = runsOf(marked, worked, kept, today);
  const days = on ? runs[runs.length - 1].days : 0;
  return {
    days,
    longest: runs.reduce((n, r) => Math.max(n, r.days), 0),
    waiting: days > 0 && missed === 1 && !marked.has(today) && !excused(kept, today),
  };
}

/** The longest of them, the newest of two as long; null for none. */
export function longestRun(marked: ReadonlySet<string>, worked: ReadonlySet<string>, kept: MemorizingKept, today: string): StreakRun | null {
  return runsOf(marked, worked, kept, today).runs.reduce<StreakRun | null>((best, r) => (best == null || r.days >= best.days ? r : best), null);
}

/** Whether a streak could go on before `from`, where what was read begins: fewer than two days with nothing come before the first. */
export function opensBefore(marked: ReadonlySet<string>, worked: ReadonlySet<string>, kept: MemorizingKept, from: string, today: string): boolean {
  let missed = 0;
  for (let day = from; day < today; day = nextIsoDay(day)) {
    if (marked.has(day)) return true;
    if (worked.has(day)) missed = 0;
    else if (!excused(kept, day)) missed += 1;
    if (missed >= 2) return false;
  }
  return true;
}
