// Carrying unrevised pages from yesterday's session into today's.
//
// Two ways to make room, chosen in Settings ("Keep daily amount"):
//   'shift' (default) — the leftovers go first and today keeps its usual size:
//       the end of today's pages moves to tomorrow, and the rest of the plan
//       slides back by the same number of pages. Stored as a page offset on the
//       schedule (User.scheduleShiftPages) plus today's carried pages, so the
//       plan itself, its start date and the schedule type stay as they are.
//       More leftovers than today holds: today takes the oldest, as many as it
//       holds; the rest wait in the carry and go on the next revision day the
//       same way (rollCarryOver), so every day keeps its size (CARRY-2).
//   'add' — the leftovers are added on top of today's pages; nothing else moves.
//
// Carrying over happens at most once per revision day.

import { RevisionLog, User, UserPage } from '../types';
import { carriedOnItsDay, carryOverOn, getPagesForDay, getPagesScheduledForDate, keepLaterCarry, ownScheduledPages } from './algorithm';
import { catchUpPagesOf, creditIndex } from './aheadCredit';
import { dateToLocalISODay } from './schedulePlans';

export type CarryOverMode = 'shift' | 'add';
type Carry = NonNullable<User['carryOver']>;
export const DEFAULT_CARRY_OVER_MODE: CarryOverMode = 'shift';

/**
 * How many past revision days to collect leftovers from. Only yesterday for now;
 * a setting could raise it later (findLeftoverPages already takes it).
 */
/**
 * How many past revision days to collect leftovers from: yesterday and the two
 * days before it. A day missed entirely is offered too, so a missed day is
 * never simply gone.
 */
export const CARRY_OVER_LOOKBACK_DAYS = 3;

function addDays(isoDay: string, delta: number): string {
  const [y, m, d] = isoDay.split('-').map(Number);
  return dateToLocalISODay(new Date(y, m - 1, d + delta));
}

/** The pages to catch up on, and the days they were scheduled for. */
export interface Leftovers {
  pages: number[];
  /** Each leftover page's day (page → 'YYYY-MM-DD'): the day it was scheduled for. Its credit goes there. */
  from: Record<string, string>;
  /** The days that gave pages, oldest first. `missed`: nothing at all was revised that day. */
  days: { day: string; ago: number; missed: boolean }[];
}

/**
 * Pages scheduled on the previous `lookbackDays` revision days that have not
 * been revised since. A day with a session plans the pages of that session; a
 * day with no session plans what the schedule gave it (`scheduledOn`), so a
 * day missed entirely is offered in full. A page revised at any point in the
 * window (or already in today's session) is left out, whichever day it was
 * scheduled for. Oldest day first, in session order.
 */
export function findLeftovers(
  logs: RevisionLog[],
  today: string,
  todaysPages: number[],
  memorized: Set<number>,
  lookbackDays: number = CARRY_OVER_LOOKBACK_DAYS,
  scheduledOn: (day: string) => number[] = () => [],
): Leftovers {
  const firstDay = addDays(today, -lookbackDays);
  const revisedSince = new Map<number, string>(); // page -> latest day revised
  for (const log of logs) {
    if (log.date < firstDay || log.date > today) continue;
    // Catch-up pages sit in the session's credit, not its pagesRevised (SESS-7). They are a day's
    // assignment when Keep daily amount filled the day with them, and were revised there.
    for (const p of [...log.pagesRevised, ...catchUpPagesOf(log)]) {
      const prev = revisedSince.get(p);
      if (!prev || log.date > prev) revisedSince.set(p, log.date);
    }
  }

  const exclude = new Set(todaysPages);
  const credit = creditIndex(logs);
  const out: Leftovers = { pages: [], from: {}, days: [] };
  for (let back = lookbackDays; back >= 1; back--) {
    const day = addDays(today, -back);
    const dayLogs = logs.filter((l) => l.date === day);
    const assigned = [...new Set(dayLogs.flatMap((l) => l.assignedPages ?? []))];
    const planned = assigned.length > 0 ? assigned : scheduledOn(day);
    const before = out.pages.length;
    for (const p of planned) {
      const revised = revisedSince.get(p);
      // Revised at any point in the window, whichever day it was planned for.
      if (revised) continue;
      // Revised ahead for this day: done, not a leftover.
      if (credit.get(day)?.has(p)) continue;
      if (exclude.has(p) || !memorized.has(p)) continue;
      exclude.add(p);
      out.pages.push(p);
      out.from[String(p)] = day;
    }
    if (out.pages.length > before) {
      out.days.push({ day, ago: back, missed: !dayLogs.some((l) => l.pagesRevised.length > 0) });
    }
  }
  return out;
}

/**
 * What Home offers to catch up on for the revision day `today`: findLeftovers
 * with the schedule read from the user. A day before the last carry-over is not
 * read from the schedule: a carry moves the whole schedule, so an earlier day
 * would show pages it never had. Nothing is offered once today has carried over.
 */
export function leftoversFor(
  user: User,
  logs: RevisionLog[],
  today: string,
  todaysPages: number[],
  memorizedPages: UserPage[],
): Leftovers {
  const none: Leftovers = { pages: [], from: {}, days: [] };
  if (hasCarriedOver(user, today)) return none;
  const memorized = new Set(memorizedPages.map((p) => p.pageNumber));
  // Only a carry of leftovers moves the schedule; pages put on tomorrow by "Revise these first
  // tomorrow" move nothing, and hid today's leftovers when they were the last carry.
  const carriedDay = user.carryOver && holdsLeftovers(user.carryOver) ? user.carryOver.day : undefined;
  const scheduledOn = (day: string) => {
    if (carriedDay && day < carriedDay) return [];
    const [y, m, d] = day.split('-').map(Number);
    return getPagesForDay(user, new Date(y, m - 1, d), memorizedPages);
  };
  return findLeftovers(logs, today, todaysPages, memorized, CARRY_OVER_LOOKBACK_DAYS, scheduledOn);
}

/** The leftover pages alone (see findLeftovers). */
export function findLeftoverPages(
  logs: RevisionLog[],
  today: string,
  todaysPages: number[],
  memorized: Set<number>,
  lookbackDays: number = CARRY_OVER_LOOKBACK_DAYS,
): number[] {
  return findLeftovers(logs, today, todaysPages, memorized, lookbackDays).pages;
}

/**
 * Whether leftovers were already carried into the revision day `today` (once a day, CARRY-1). Pages
 * Insights put there alone don't count: they never stop the catch-up (ACT-24). Before Nov 8 2026 they
 * did, so on their day the leftovers of the days before weren't offered, and Add to today did nothing.
 */
export function hasCarriedOver(user: User | null | undefined, today: string): boolean {
  const carry = carryOverOn(user, today);
  return carry != null && holdsLeftovers(carry);
}

/** Whether a carry holds leftovers (pages from earlier days), not only the pages Insights put there. */
function holdsLeftovers(carry: Carry): boolean {
  return carry.source !== 'insights' || carry.pages.some((p) => carry.from?.[String(p)] != null);
}

/**
 * The pages Insights put in front of `day` ("Revise these first tomorrow", ACT-24): an Insights carry's
 * pages without the leftovers added to it since, which have the day they were missed in `from`. They
 * are extra: never needed for the day to be done.
 */
export function insightsPagesOn(user: Pick<User, 'carryOver'> | null | undefined, day: string): Set<number> {
  const carry = carryOverOn(user, day);
  if (!carry || carry.source !== 'insights') return new Set();
  return new Set(carry.pages.filter((p) => carry.from?.[String(p)] == null));
}

/**
 * The user after carrying `leftovers` into the revision day `revisionDate`.
 *
 * 'shift': the schedule moves back by `skip` pages, so today's scheduled pages
 * start with the `skip` pages before them in the plan (yesterday's tail, which
 * was revised or is among the leftovers); those are replaced by the leftovers.
 * `skip` is capped at today's size: with more leftovers than that, today holds
 * the oldest of them, as many as it holds, and the whole of today's plan moves
 * on a day. The rest stay in the carry, after them (carriedOnItsDay), and go on
 * the next revision day (rollCarryOver): today keeps its size (CARRY-2; Majd,
 * Dec 19 2026: 30 pages after three missed days of 10 with Keep daily amount).
 * On an off day nothing shifts and the leftovers are simply today's pages.
 */
export function applyCarryOver(
  user: User,
  memorizedPages: UserPage[],
  leftovers: number[],
  revisionDate: Date,
  from?: Record<string, string>,
): User {
  const today = dateToLocalISODay(revisionDate);
  if (leftovers.length === 0 || hasCarriedOver(user, today)) return user;
  const mode = user.carryOverMode ?? DEFAULT_CARRY_OVER_MODE;
  // Tomorrow's pages put there by "Revise these first tomorrow" stay, beside today's.
  const later = keepLaterCarry(user, today);
  // Today's pages from Insights stay first and stay labelled; the leftovers follow, each with the day
  // it was missed, which is also how they're told apart from the Insights pages (ACT-24). Without
  // `from`, they're yesterday's.
  const insights = [...insightsPagesOn(user, today)].filter((p) => !leftovers.includes(p));
  // The Insights pages are extra: only the leftovers take the place of today's own pages.
  const scheduled = mode === 'add' ? [] : getPagesScheduledForDate(user, revisionDate, memorizedPages);
  // Leftovers that wait for the days after are told apart by `from` (carriedOnItsDay).
  const waits = scheduled.length > 0 && leftovers.length > scheduled.length;
  const days =
    from ?? (insights.length > 0 || waits ? Object.fromEntries(leftovers.map((p) => [String(p), addDays(today, -1)])) : undefined);
  const carried = {
    day: today,
    pages: [...insights, ...leftovers],
    ...(days ? { from: pick(days, leftovers) } : {}),
    ...(insights.length > 0 ? { source: 'insights' as const } : {}),
    ...later,
  };
  if (mode === 'add') {
    return { ...user, carryOver: { ...carried, skip: 0 } };
  }
  const skip = Math.min(leftovers.length, scheduled.length);
  return {
    ...user,
    scheduleShiftPages: (user.scheduleShiftPages ?? 0) + skip,
    carryOver: { ...carried, skip },
  };
}

/**
 * The user after saving a plan from the editor. The editor showed the shifted
 * schedule, so the shift is now part of the plan. Today's carry-over stays as
 * it is, `skip` included: the plan's day for today is the day the editor
 * showed, which starts with the `skip` pages the leftovers stand in for
 * (yesterday's end, revised or carried). Setting `skip` to 0 brought those back
 * into today, a page revised yesterday among them (CARRY-5, fixed Nov 2026).
 */
export function settleCarryOverForNewPlan(user: User): User {
  return user.scheduleShiftPages ? { ...user, scheduleShiftPages: 0 } : user;
}

/** The source days of the carried pages only (a map keyed by page number as a string). */
function pick(from: Record<string, string>, pages: number[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of pages) if (from[String(p)]) out[String(p)] = from[String(p)];
  return out;
}

/**
 * The user once the leftovers a Keep daily amount carry had no room for go on the revision day
 * `revisionDate` (CARRY-2): the carry's leftovers not revised since its day, oldest first, carried
 * as Add to today carries them (applyCarryOver), so the day takes as many as it holds and the rest
 * wait again. Leftovers its own day didn't get to come first. The same user when nothing waits, or
 * the day already has a carry of leftovers.
 */
export function rollCarryOver(user: User, logs: RevisionLog[], revisionDate: Date, memorizedPages: UserPage[]): User {
  const carry = user.carryOver;
  const today = dateToLocalISODay(revisionDate);
  if (!carry || carry.day >= today || !carry.from) return user;
  const from = carry.from;
  const isLeftover = (p: number) => from[String(p)] != null;
  const leftovers = carry.pages.filter(isLeftover);
  if (carriedOnItsDay(carry).filter(isLeftover).length >= leftovers.length) return user;
  // Revised since the carry's day: in a session's own pages, caught up or revised ahead.
  const revised = new Set<number>();
  for (const log of logs) {
    if (log.date < carry.day) continue;
    for (const p of log.pagesRevised) revised.add(p);
    for (const pages of Object.values(log.ahead ?? {})) for (const p of pages) revised.add(p);
  }
  const memorized = new Set(memorizedPages.map((p) => p.pageNumber));
  const still = leftovers.filter((p) => !revised.has(p) && memorized.has(p));
  if (still.length === 0) return user;
  const rolled = applyCarryOver(user, memorizedPages, still, revisionDate, from);
  if (rolled === user || !rolled.carryOver) return rolled;
  // Each missed day keeps all its pages in `from`, those revised already too: a missed day's plan is read from
  // them (planDuePages), so its pages caught up still finish it (SESS-6).
  return { ...rolled, carryOver: { ...rolled.carryOver, from: { ...from, ...rolled.carryOver.from } } };
}

/** The pages carried into `day` (none unless the carry is for that day), without those waiting for the days after. */
export function carriedPagesFor(user: User, day: string): Set<number> {
  const carry = carryOverOn(user, day);
  return new Set(carry ? carriedOnItsDay(carry) : []);
}

/**
 * Today's OWN pages: the day's pages without the ones carried in from earlier days. Today is done
 * when these are credited to today; a catch-up page is credited to the day it was missed (SESS-7).
 * A page Insights put first that the day has anyway is still its own (with `memorizedPages`, which
 * the schedule is read from): Majd's phone, Nov 8 2026, put every page of the day first, so none was
 * its own and the day could never be done ("28 of 28", Continue revision).
 */
export function ownPagesOf(pages: readonly number[], user: User, day: string, memorizedPages?: UserPage[]): number[] {
  const carried = carriedPagesFor(user, day);
  const insights = insightsPagesOn(user, day);
  const scheduled =
    memorizedPages && insights.size > 0 ? new Set(ownScheduledPages(user, parseDay(day), memorizedPages)) : null;
  return pages.filter((p) => !carried.has(p) || (scheduled != null && insights.has(p) && scheduled.has(p)));
}

function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * A day's due pages from the plan, for a day with no session to say what it held. A day the last
 * carry took pages from is read from the carry: those pages are what it had (Keep daily amount has
 * moved the schedule since, so the plan would give that day other pages, and catching its pages up
 * never finished it: a missed yesterday added to today and revised didn't restore the streak).
 * Any other day is read from the plan (duePagesOf).
 */
export function planDuePages(user: User, day: string, memorizedPages: UserPage[]): number[] {
  const carry = user.carryOver;
  if (carry && day < carry.day && carry.from) {
    const from = carry.from;
    // With the pages a roll left out of the carry once revised (rollCarryOver), after the rest.
    const inCarry = carry.pages.filter((p) => from[String(p)] === day);
    const left = Object.keys(from)
      .map(Number)
      .filter((p) => from[String(p)] === day && !inCarry.includes(p));
    const gave = [...inCarry, ...left];
    if (gave.length > 0) return gave;
  }
  return duePagesOf(getPagesForDay(user, parseDay(day), memorizedPages), user, day, memorizedPages);
}

/**
 * The pages that make `day` done (SESS-7): its own pages; or, when Keep daily amount moved all of
 * them on (the carried pages fill the day, CARRY-2), its carried pages. Those still count for the
 * days they were missed; revising them in the day's session is what finishes the day (Majd, Nov 7
 * 2026: "let it be missed pages only"). Its own pages are the next day's, done by revising ahead.
 */
export function duePagesOf(pages: readonly number[], user: User, day: string, memorizedPages?: UserPage[]): number[] {
  const own = ownPagesOf(pages, user, day, memorizedPages);
  if (own.length > 0) return own;
  const carry = carryOverOn(user, day);
  if (!carry || !(carry.skip && carry.skip > 0)) return own;
  const carried = carriedPagesFor(user, day);
  // The pages from Insights stay extra, even beside leftovers that fill the day (ACT-24).
  const insights = insightsPagesOn(user, day);
  return pages.filter((p) => carried.has(p) && !insights.has(p));
}

/**
 * The pages from Insights among `pages` (a day's pages in a session) that are extra there (ACT-24): put in front of
 * the day, not its own, nor a catch-up page. None on a day with no pages of its own (an off day): there they are what
 * finishes it.
 */
export function insightsExtrasOf(pages: readonly number[], user: User, day: string, memorizedPages: UserPage[]): number[] {
  const insights = insightsPagesOn(user, day);
  if (insights.size === 0) return [];
  const own = new Set(ownPagesOf(pages, user, day, memorizedPages));
  if (own.size === 0) return [];
  return pages.filter((p) => insights.has(p) && !own.has(p));
}

/** The day a carried page is credited to, when it came from an earlier day; null otherwise. */
export function catchUpDayOf(user: User, day: string, page: number): string | null {
  const carry = carryOverOn(user, day);
  if (!carry) return null;
  const from = carry.from?.[String(page)];
  return from && from < day ? from : null;
}
