// An account from before moves to the mushaf's own ajzaʼ (SCHED-2): the one write that does it, and the one that undoes it.
//
// Today never moves: it is held as it is, page for page, and counts as it did. Tomorrow is the real juz holding the page
// tomorrow would have started on, so no page is missed; the pages of that juz before it come twice, once.

import {
  calendarDaysBetween,
  getPagesForDay,
  getPagesScheduledForDate,
  juzModeCycle,
  juzOfPageFor,
  keepLaterCarry,
} from './algorithm';
import { catchUpDayOf, duePagesOf, insightsPagesOn } from './carryOver';
import { isJuzMode } from './jump';
import { dateToLocalISODay } from './schedulePlans';
import type { User, UserPage } from '../types';

export type JuzMove = Pick<User, 'juzDays'> & Partial<Pick<User, 'scheduleAnchorDate' | 'scheduleShiftPages' | 'carryOver'>>;

const sameList = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((p, i) => p === b[i]);

/** At noon, so another time zone still reads the same day (as a jump's start date, lib/jump). */
const daysBefore = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - n, 12).toISOString();

/** What a day is to the user: its pages in order, which of them make it done, which are extra, and the day each caught-up one was missed. */
function dayAsShown(user: User, date: Date, memorized: UserPage[]): string {
  const day = dateToLocalISODay(date);
  const pages = getPagesForDay(user, date, memorized);
  return JSON.stringify([
    pages,
    duePagesOf(pages, user, day, memorized),
    pages.filter((p) => insightsPagesOn(user, day).has(p)),
    pages.map((p) => catchUpDayOf(user, day, p)),
  ]);
}

/**
 * The user's schedule read by `juzDays`' boundaries from tomorrow on, today held. Null when today can't be held exactly (a
 * day with pages added from other days, whose labels the hold would lose): another day, then.
 */
function moveTo(user: User, juzDays: User['juzDays'], revisionDate: Date, memorized: UserPage[]): JuzMove | null {
  // Pages a day, a custom plan, or nothing memorized yet: no day is worked out by juz, so only the mark changes.
  if (!isJuzMode(user) || memorized.length === 0) return { juzDays };
  const was = juzModeCycle(user, memorized)!;
  const next: User = { ...user, juzDays };
  const now = juzModeCycle(next, memorized)!;
  // The same days either way (no surah of theirs crosses a juz): nothing moves.
  if (was.cycle.length === now.cycle.length && was.cycle.every((d, i) => sameList(d, now.cycle[i]))) return { juzDays };

  const tomorrow = new Date(revisionDate.getFullYear(), revisionDate.getMonth(), revisionDate.getDate() + 1);
  const starts = getPagesScheduledForDate(user, tomorrow, memorized)[0];
  // A plan that hasn't begun gives today and tomorrow nothing: it begins on its first juz, on its day.
  if (starts == null) return { juzDays };
  // Tomorrow's juz starts a day of the new pattern; when it can't (two juz a day over an odd split), the nearest one before it.
  const juz = now.juzList.indexOf(juzOfPageFor(next)(starts));
  const n = now.juzList.length;
  let day = -1;
  for (let back = 0; day < 0 && back < n; back++) {
    day = now.cycle.findIndex((_, d) => (d * now.juzPerDay) % n === (juz - back + n) % n);
  }
  // The start never moves later: the days before are still read from the plan.
  const since = calendarDaysBetween(new Date(user.scheduleAnchorDate || user.createdAt), tomorrow);
  const length = now.cycle.length;
  const start = { scheduleAnchorDate: daysBefore(tomorrow, day + length * Math.max(0, Math.ceil((since - day) / length))), scheduleShiftPages: 0 };

  const today = dateToLocalISODay(revisionDate);
  const pages = getPagesForDay(user, revisionDate, memorized);
  const skip = getPagesScheduledForDate({ ...next, ...start }, revisionDate, memorized).length;
  const move: JuzMove = { juzDays, ...start, carryOver: { day: today, pages, skip, ...keepLaterCarry(user, today) } };
  return dayAsShown({ ...user, ...move }, revisionDate, memorized) === dayAsShown(user, revisionDate, memorized) ? move : null;
}

/** The move to the mushaf's own ajzaʼ on the revision day `revisionDate`; null when it has to wait for another day. */
export function toMushafJuz(user: User, revisionDate: Date, memorized: UserPage[]): JuzMove | null {
  const before = { anchor: user.scheduleAnchorDate || user.createdAt, shift: user.scheduleShiftPages ?? 0 };
  return moveTo(user, { by: 'mushaf', since: dateToLocalISODay(revisionDate), before }, revisionDate, memorized);
}

/**
 * An account put back, in one write, and never moved again by itself (null). On the day it moved, exactly as it was; later,
 * as the move itself is made: today held, and tomorrow the day, as they were grouped before, of the page it starts on.
 */
export function backFromMushafJuz(user: User, revisionDate: Date, memorized: UserPage[]): JuzMove | null {
  const { since, before } = user.juzDays ?? {};
  if (before && since === dateToLocalISODay(revisionDate)) {
    return { juzDays: null, scheduleAnchorDate: before.anchor, scheduleShiftPages: before.shift, carryOver: keepNext(user, since) };
  }
  return moveTo(user, null, revisionDate, memorized);
}

/** Pages put on a later day stay there once today's hold is let go. */
function keepNext(user: User, day: string): User['carryOver'] {
  const { next } = keepLaterCarry(user, day);
  return next ? { ...next, skip: 0 } : null;
}
