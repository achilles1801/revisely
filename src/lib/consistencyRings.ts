// Consistency, "Week rings" (BEHAVIOUR.md ACT-70, Revisely Dev; Majd, Dec 7 2026: "idek what 2 of 2 days even means that's so
// confusing -- like is that just my revision streak? ... there's 29 then next to it a 6 like who's gonna sit there and figure out what
// days those were and how would it even be more than 1 if a user revises once a day anyways"). A week is a ring of its seven days,
// each one done or not; the weeks before are small rings in a row. Pure: which days each ring has, the days in a row, and the week he
// usually has. Days are YYYY-MM-DD revision days; a week starts on Sunday, as Activity's does.

import { weekStart } from './activityHeatmap';
import { weekDays } from './activityCalendar';
import { daysBetween, shiftDay } from './dayKeys';
import { aliveStreak } from './streak';
import type { InsightsRange } from './insightsRange';

/** A day of a ring: done; missed; still to come; or before the first day counted (not missed: nothing was to be done yet). */
export type RingDay = 'done' | 'missed' | 'later' | 'before';

export interface RingWeek {
  /** Its Sunday. */
  start: string;
  /** Its seven days, Sunday first. */
  days: string[];
  states: RingDay[];
  /** Days done in it. */
  done: number;
  /** Today's week. */
  current: boolean;
}

/** One week's ring. */
export function ringWeek(start: string, done: ReadonlySet<string>, today: string, from: string | null): RingWeek {
  const days = weekDays(start);
  const states = days.map((d): RingDay => (d > today ? 'later' : done.has(d) ? 'done' : from && d < from ? 'before' : 'missed'));
  return { start, days, states, done: states.filter((s) => s === 'done').length, current: start === weekStart(today) };
}

/** The weeks the row shows for a range: at least four, a range's worth, all of them since the first day for All time. */
export function weeksFor(range: InsightsRange): number {
  return range === 'all' ? Infinity : Math.max(4, Math.ceil(range / 7));
}

/**
 * The rings, oldest first, ending with this week: back to the first day counted (no empty weeks before he began), and no further
 * than `most` weeks. With nothing counted yet, this week alone.
 */
export function ringWeeks(done: ReadonlySet<string>, today: string, from: string | null, most: number): RingWeek[] {
  const last = weekStart(today);
  const first = from && from <= today ? weekStart(from) : last;
  const count = Math.min(most, Math.round(daysBetween(first, last) / 7) + 1);
  const out: RingWeek[] = [];
  for (let i = count - 1; i >= 0; i--) out.push(ringWeek(shiftDay(last, -7 * i), done, today, from));
  return out;
}

/** The days in a row, counting back from today if it is done, else from yesterday (the streak lives until today ends). */
export const inARow = (done: ReadonlySet<string>, today: string): number => aliveStreak(done, today);

/** The latest day done, today or before; null if none. */
export function lastDone(done: ReadonlySet<string>, today: string): string | null {
  let best: string | null = null;
  for (const d of done) if (d <= today && (best == null || d > best)) best = d;
  return best;
}

/**
 * The days he has most weeks: the middle of his whole weeks so far (weeks wholly after the first day counted and before this one),
 * once there are two of them; else null.
 */
export function usualWeek(weeks: readonly RingWeek[]): number | null {
  const whole = weeks.filter((w) => !w.current && !w.states.includes('before')).map((w) => w.done);
  if (whole.length < 2) return null;
  const sorted = [...whole].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/** Where a day's arc sits on its ring: its middle, in degrees clockwise from the top, Sunday first; mirrored right to left. */
export function arcMiddle(index: number, rtl = false): number {
  const a = (index + 0.5) * (360 / 7);
  return rtl ? 360 - a : a;
}
