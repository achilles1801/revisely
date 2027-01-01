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

const sameDays = (a: readonly number[][], b: readonly number[][]) => JSON.stringify(a) === JSON.stringify(b);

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
  if (sameDays(was.cycle, now.cycle)) return { juzDays };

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

  return held(user, { juzDays, ...start }, revisionDate, memorized);
}

/** `to` with today held as the user has it now, page for page; null when that would lose which of its pages were added, and why. */
function held(user: User, to: JuzMove, revisionDate: Date, memorized: UserPage[]): JuzMove | null {
  const today = dateToLocalISODay(revisionDate);
  const pages = getPagesForDay(user, revisionDate, memorized);
  const skip = getPagesScheduledForDate({ ...user, ...to }, revisionDate, memorized).length;
  const move: JuzMove = { ...to, carryOver: { day: today, pages, skip, ...keepLaterCarry(user, today) } };
  return dayAsShown({ ...user, ...move }, revisionDate, memorized) === dayAsShown(user, revisionDate, memorized) ? move : null;
}

/** The move to the mushaf's own ajzaʼ on the revision day `revisionDate`; null when it has to wait for another day. */
export function toMushafJuz(user: User, revisionDate: Date, memorized: UserPage[]): JuzMove | null {
  const before = { anchor: user.scheduleAnchorDate || user.createdAt, shift: user.scheduleShiftPages ?? 0 };
  return moveTo(user, { by: 'mushaf', since: dateToLocalISODay(revisionDate), before }, revisionDate, memorized);
}

/**
 * An account put back, in one write, and never moved again by itself (null). On the day it moved, its days go on exactly as
 * they were to; later, or once the plan was started again somewhere else (Jump to), as the move itself is made: today held,
 * and tomorrow the day, as they were grouped before, of the page it starts on. Null when today can't be held: another day.
 */
export function backFromMushafJuz(user: User, revisionDate: Date, memorized: UserPage[]): JuzMove | null {
  const today = dateToLocalISODay(revisionDate);
  const { since, before } = user.juzDays ?? {};
  if (before && since === today) {
    const start = { scheduleAnchorDate: before.anchor, scheduleShiftPages: before.shift };
    const move = moveTo({ ...user, juzDays: undefined, ...start }, user.juzDays, revisionDate, memorized);
    if (move?.scheduleAnchorDate === user.scheduleAnchorDate && move.scheduleShiftPages === user.scheduleShiftPages) {
      return held(user, { juzDays: null, ...start }, revisionDate, memorized);
    }
  }
  return moveTo(user, null, revisionDate, memorized);
}

/** Whether the days changed with the move made on the revision day `day`: Home says so that day (SCHED-2). */
export function juzDaysMovedOn(user: User, day: string, memorized: UserPage[]): boolean {
  if (user.juzDays?.since !== day || !isJuzMode(user) || memorized.length === 0) return false;
  return !sameDays(juzModeCycle({ ...user, juzDays: undefined }, memorized)!.cycle, juzModeCycle(user, memorized)!.cycle);
}
